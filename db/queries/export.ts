import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, drafts, leads } from "@/db/schema";

export async function listExportRowsForCampaign(
  workspaceId: string,
  campaignId: string,
) {
  return db
    .select({
      id: leads.id,
      eligible:sql<boolean>`approved_destination(leads)`,
      raw: leads.rawRowJson,
      verified: drafts.sourceVerifiedAt,
      edited: drafts.editedAt,
      created: leads.createdAt,
      destination: leads.pushDestination,
      email: leads.email,
      firstName: leads.firstName,
      lastName: leads.lastName,
      company: leads.company,
      title: leads.title,
      website: leads.website,
      exclusionStatus: leads.exclusionStatus,
      exclusionReason: leads.exclusionReason,
      researchStatus: leads.researchStatus,
      reviewStatus: leads.reviewStatus,
      rejectionReason: leads.rejectionReason,
      apiCostCents: leads.apiCostCents,
      pushedToSmartleadAt: leads.pushedToSmartleadAt,
      claim: drafts.claim,
      sourceUrl: drafts.sourceUrl,
      sourceSnippet: drafts.sourceSnippet,
      touch1: drafts.touch1,
      touch2: drafts.touch2,
      touch3: drafts.touch3,
      touch4: drafts.touch4,
    })
    .from(leads)
    .leftJoin(
      drafts,
      and(eq(drafts.leadId, leads.id), eq(drafts.workspaceId, workspaceId)),
    )
    .where(
      and(eq(leads.workspaceId, workspaceId), eq(leads.campaignId, campaignId)),
    )
    .orderBy(asc(leads.createdAt));
}

export async function listUnpushedApprovedLeads(
  workspaceId: string,
  campaignId: string,
) {
  return db
    .select({ id: leads.id })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        sql`pushable(leads)`,
      ),
    )
    .orderBy(asc(leads.id))
    .limit(10);
}

export async function claimPush(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  token: string,
  dest: string,
) {
  const { rows } = await db.execute<
    import("@/lib/smartlead").SmartleadLeadPayload & Record<string, unknown>
  >(sql`
 select l.id,l.email,l.first_name "firstName",l.last_name "lastName",l.company,l.website,l.title,d.claim,d.source_url "sourceUrl",d.touch1,d.touch2,d.touch3,d.touch4
 from claim_push(${workspaceId},${campaignId},${leadId},${token},${dest}) l
 join drafts d on d.workspace_id=l.workspace_id and d.lead_id=l.id`);
  return rows[0];
}
export async function markLeadsPushedToSmartlead(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  token: string,
  dest: string,
) {
  await db.execute(sql`with confirmed as (
 update leads set pushed_to_smartlead_at=now() at time zone 'UTC',push_token=null
 where workspace_id=${workspaceId} and campaign_id=${campaignId} and id=${leadId} and push_token=${token} returning id)
 update campaigns set smartlead_campaign_id=${dest},status='pushed'
 where workspace_id=${workspaceId} and id=${campaignId} and exists(select from confirmed)`);
}

export async function getCampaignExportSummary(
  workspaceId: string,
  campaignId: string,
) {
  const [campaignRow] = await db
    .select({
      smartleadCampaignId: campaigns.smartleadCampaignId,
    })
    .from(campaigns)
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId)),
    )
    .limit(1);

  const [counts] = await db
    .select({
      totalRows: sql<number>`count(*)::int`,
      approvedCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.reviewStatus} = 'approved')::int`,
      pushedCount: sql<number>`count(*) filter (where ${leads.pushedToSmartleadAt} is not null)::int`,
      unpushedApprovedCount: sql<number>`count(*) filter(where pushable(leads))::int`,
      uncertain: sql<number>`count(*) filter(where push_token is not null)::int`,
    })
    .from(leads)
    .where(
      and(eq(leads.workspaceId, workspaceId), eq(leads.campaignId, campaignId)),
    );

  return {
    uncertain: counts?.uncertain ?? 0,
    totalRows: counts?.totalRows ?? 0,
    approvedCount: counts?.approvedCount ?? 0,
    pushedCount: counts?.pushedCount ?? 0,
    unpushedApprovedCount: counts?.unpushedApprovedCount ?? 0,
    smartleadCampaignId: campaignRow?.smartleadCampaignId ?? null,
  };
}
