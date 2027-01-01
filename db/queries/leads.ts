import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, leads } from "@/db/schema";

export async function getPendingKeptLeadsForCampaign(
  workspaceId: string,
  campaignId: string,
) {
  return db
    .select({
      id: leads.id,
      campaignId: leads.campaignId,
      researchStatus: leads.researchStatus,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
        inArray(leads.researchStatus, ["pending", "failed"]),
      ),
    );
}

export async function getLeadForResearch(workspaceId: string, leadId: string) {
  const [row] = await db
    .select({
      id: leads.id,
      workspaceId: leads.workspaceId,
      campaignId: leads.campaignId,
      email: leads.email,
      firstName: leads.firstName,
      lastName: leads.lastName,
      company: leads.company,
      title: leads.title,
      website: leads.website,
      exclusionStatus: leads.exclusionStatus,
      researchStatus: leads.researchStatus,
      researchRun: leads.researchRun,
      apiCostCents: leads.apiCostCents,
      offer: campaigns.offer,
      icp: campaigns.icp,
      toneNotes: campaigns.toneNotes,
    })
    .from(leads)
    .innerJoin(
      campaigns,
      and(
        eq(leads.campaignId, campaigns.id),
        eq(campaigns.workspaceId, workspaceId),
      ),
    )
    .where(and(eq(leads.workspaceId, workspaceId), eq(leads.id, leadId)))
    .limit(1);

  return row ?? null;
}

export function researchBudget(trial: boolean) {
  const value = Number(
    trial
      ? (process.env.TRIAL_RESEARCH_CENTS ?? 300)
      : (process.env.PAID_RESEARCH_CENTS ?? 10000),
  );
  return Number.isSafeInteger(value) && value >= 0 && value <= 2147483647
    ? value
    : 0;
}
export async function reserveResearch(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  run: string,
  stage: "search" | "draft",
) {
  const { rows } = await db.execute(
    sql`select reserve_research(${workspaceId},${campaignId},${leadId},${run},${stage},${researchBudget(true)},${researchBudget(false)}) ok`,
  );
  return rows[0]?.ok === true;
}

export async function failResearch(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  run: string,
) {
  await db
    .update(leads)
    .set({ researchStatus: "failed" })
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.id, leadId),
        eq(leads.researchRun, run),
        eq(leads.researchStatus, "researching"),
      ),
    );
}

export async function saveLeadDraftAndComplete(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  run: string,
  data: import("@/lib/research/draft").DraftSequenceOutput,
) {
  const verified = !!(
    data.claim &&
    data.sourceUrl &&
    data.sourceSnippet?.includes(data.claim)
  );
  await db.execute(sql`with completed as (
 update leads set research_status=${verified ? "ready_for_review" : "no_source"}::research_status,updated_at=now() at time zone 'UTC'
 where workspace_id=${workspaceId} and campaign_id=${campaignId} and id=${leadId} and research_run=${run} and research_status='researching'
 returning workspace_id,id)
 insert into drafts(workspace_id,lead_id,claim,source_url,source_snippet,source_verified_at,touch1,touch2,touch3,touch4)
 select workspace_id,id,${verified ? data.claim : null},${verified ? data.sourceUrl : null},${verified ? data.sourceSnippet : null},case when ${verified} then now() at time zone 'UTC' end,
 ${data.touch1},${data.touch2},${data.touch3},${data.touch4} from completed on conflict(lead_id) do nothing`);
}

export async function updateCampaignStatus(
  workspaceId: string,
  campaignId: string,
  status: "draft" | "cleaning" | "researching" | "ready" | "pushed",
) {
  const [updated] = await db
    .update(campaigns)
    .set({ status })
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId)),
    )
    .returning();

  return updated ?? null;
}

export async function recomputeCampaignResearchStatus(
  workspaceId: string,
  campaignId: string,
) {
  const [remaining] = await db
    .select({
      activeCount: sql<number>`count(*)::int`,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
        inArray(leads.researchStatus, ["pending", "researching"]),
      ),
    );

  if ((remaining?.activeCount ?? 0) === 0) {
    return updateCampaignStatus(workspaceId, campaignId, "ready");
  }

  return null;
}

export async function getCampaignResearchSummary(
  workspaceId: string,
  campaignId: string,
) {
  const [row] = await db
    .select({
      blocked: sql<number>`count(*) filter(where research_stage='blocked')::int`,
      pending: sql<number>`count(*) filter (where ${leads.researchStatus} = 'pending')::int`,
      researching: sql<number>`count(*) filter (where ${leads.researchStatus} = 'researching')::int`,
      ready_for_review: sql<number>`count(*) filter (where ${leads.researchStatus} = 'ready_for_review')::int`,
      no_source: sql<number>`count(*) filter (where ${leads.researchStatus} = 'no_source')::int`,
      failed: sql<number>`count(*) filter (where ${leads.researchStatus} = 'failed')::int`,
      totalApiCostCents: sql<number>`coalesce(sum(${leads.apiCostCents}), 0)::int`,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
      ),
    );

  const pending = row?.pending ?? 0;
  const researching = row?.researching ?? 0;
  const readyForReview = row?.ready_for_review ?? 0;
  const noSource = row?.no_source ?? 0;
  const failed = row?.failed ?? 0;

  return {
    blocked: row?.blocked ?? 0,
    pending,
    researching,
    readyForReview,
    noSource,
    failed,
    retryableCount: pending + failed,
    totalApiCostCents: row?.totalApiCostCents ?? 0,
  };
}
