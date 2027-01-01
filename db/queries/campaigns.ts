import {
  getTableColumns,
  and,
  asc,
  desc,
  eq,
  isNotNull,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { campaigns, leads } from "@/db/schema";
import type { ClassifiedLead, CleanupSummary } from "@/lib/csv-cleanup";
import type { CampaignContextInput } from "@/lib/validators/campaigns";

const LEAD_INSERT_CHUNK_SIZE = 200;

export async function listCampaignsByWorkspace(workspaceId: string) {
  return db
    .select()
    .from(campaigns)
    .where(eq(campaigns.workspaceId, workspaceId))
    .orderBy(desc(campaigns.createdAt));
}

export async function getCampaignById(workspaceId: string, campaignId: string) {
  const [campaign] = await db
    .select({
      ...getTableColumns(campaigns),
      stale: sql<boolean>`(heartbeat is null or heartbeat<=now()-interval '10 minutes')`,
    })
    .from(campaigns)
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId)),
    )
    .limit(1);

  return campaign ?? null;
}

export async function getAlreadyContactedEmails(workspaceId: string) {
  const rows = await db
    .select({ email: leads.email })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        isNotNull(leads.pushedToSmartleadAt),
      ),
    );

  return new Set(rows.map((r) => r.email.toLowerCase()));
}

export async function createCampaignWithLeads(
  workspaceId: string,
  data: {
    context: CampaignContextInput;
    leads: ClassifiedLead[];
    summary: CleanupSummary;
  },
) {
  const campaignId = crypto.randomUUID();
  const insertCampaign = db
    .insert(campaigns)
    .values({
      id: campaignId,
      workspaceId,
      name: data.context.name,
      offer: data.context.offer,
      icp: data.context.icp,
      toneNotes: data.context.toneNotes?.trim()
        ? data.context.toneNotes.trim()
        : null,
      status: "draft",
      totalRows: data.summary.totalRows,
      keptRows: data.summary.keptRows,
      droppedRows: data.summary.droppedRows,
    })
    .returning();

  const chunks = [];
  for (let i = 0; i < data.leads.length; i += LEAD_INSERT_CHUNK_SIZE) {
    const chunk = data.leads.slice(i, i + LEAD_INSERT_CHUNK_SIZE);
    chunks.push(
      db.insert(leads).values(
        chunk.map((lead) => ({
          workspaceId,
          campaignId,
          email: lead.email,
          firstName: lead.firstName,
          lastName: lead.lastName,
          company: lead.company,
          title: lead.title,
          website: lead.website,
          rawRowJson: lead.rawRowJson,
          exclusionStatus: lead.exclusionStatus,
          exclusionReason: lead.exclusionReason,
        })),
      ),
    );
  }
  const [[campaign]] = await db.batch([insertCampaign, ...chunks]);
  return campaign;
}

export async function listLeadsByCampaign(
  workspaceId: string,
  campaignId: string,
  filter: "all" | "kept" | "dropped" = "all",
  page = 1,
) {
  const conditions = [
    eq(leads.workspaceId, workspaceId),
    eq(leads.campaignId, campaignId),
  ];

  if (filter === "kept" || filter === "dropped") {
    conditions.push(eq(leads.exclusionStatus, filter));
  }

  return db
    .select()
    .from(leads)
    .where(and(...conditions))
    .orderBy(asc(leads.createdAt), asc(leads.id))
    .limit(100)
    .offset((page - 1) * 100);
}

export async function getCampaignApprovedCount(
  workspaceId: string,
  campaignId: string,
) {
  const [counts] = await db
    .select({
      approvedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
    })
    .from(leads)
    .where(
      and(eq(leads.workspaceId, workspaceId), eq(leads.campaignId, campaignId)),
    );

  return counts?.approvedCount ?? 0;
}
