import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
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
    .select()
    .from(campaigns)
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId))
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
        isNotNull(leads.pushedToSmartleadAt)
      )
    );

  return new Set(rows.map((r) => r.email.toLowerCase()));
}

export async function createCampaignWithLeads(
  workspaceId: string,
  data: {
    context: CampaignContextInput;
    leads: ClassifiedLead[];
    summary: CleanupSummary;
  }
) {
  // neon-http does not support interactive multi-statement transactions like pg,
  // so insert the campaign first, then chunk-insert leads in batches of 200.
  const [campaign] = await db
    .insert(campaigns)
    .values({
      workspaceId,
      name: data.context.name,
      offer: data.context.offer,
      icp: data.context.icp,
      toneNotes: data.context.toneNotes?.trim() ? data.context.toneNotes.trim() : null,
      status: "draft",
      totalRows: data.summary.totalRows,
      keptRows: data.summary.keptRows,
      droppedRows: data.summary.droppedRows,
    })
    .returning();

  if (!campaign) {
    throw new Error("Failed to create campaign.");
  }

  for (let i = 0; i < data.leads.length; i += LEAD_INSERT_CHUNK_SIZE) {
    const chunk = data.leads.slice(i, i + LEAD_INSERT_CHUNK_SIZE);
    await db
      .insert(leads)
      .values(
        chunk.map((lead) => ({
          workspaceId,
          campaignId: campaign.id,
          email: lead.email,
          firstName: lead.firstName,
          lastName: lead.lastName,
          company: lead.company,
          title: lead.title,
          website: lead.website,
          rawRowJson: lead.rawRowJson,
          exclusionStatus: lead.exclusionStatus,
          exclusionReason: lead.exclusionReason,
        }))
      )
      .onConflictDoNothing({ target: [leads.campaignId, leads.email] });
  }

  const [counts] = await db
    .select({
      totalRows: sql<number>`count(*)::int`,
      keptRows: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept')::int`,
      droppedRows: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'dropped')::int`,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaign.id)
      )
    );

  const [updated] = await db
    .update(campaigns)
    .set({
      totalRows: counts?.totalRows ?? data.summary.totalRows,
      keptRows: counts?.keptRows ?? data.summary.keptRows,
      droppedRows: counts?.droppedRows ?? data.summary.droppedRows,
    })
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaign.id))
    )
    .returning();

  return updated ?? campaign;
}

export async function listLeadsByCampaign(
  workspaceId: string,
  campaignId: string,
  filter: "all" | "kept" | "dropped" = "all"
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
    .orderBy(asc(leads.createdAt));
}

export async function getCampaignApprovedCount(
  workspaceId: string,
  campaignId: string
) {
  const [counts] = await db
    .select({
      approvedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId)
      )
    );

  return counts?.approvedCount ?? 0;
}
