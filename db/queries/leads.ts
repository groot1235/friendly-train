import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, drafts, leads } from "@/db/schema";

export async function getPendingKeptLeadsForCampaign(
  workspaceId: string,
  campaignId: string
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
        inArray(leads.researchStatus, ["pending", "failed"])
      )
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
        eq(campaigns.workspaceId, workspaceId)
      )
    )
    .where(and(eq(leads.workspaceId, workspaceId), eq(leads.id, leadId)))
    .limit(1);

  return row ?? null;
}

export async function markLeadResearchStatus(
  workspaceId: string,
  leadId: string,
  status: "pending" | "researching" | "ready_for_review" | "no_source" | "failed",
  extraApiCostCents = 0
) {
  const safeExtra = Math.max(0, Math.round(extraApiCostCents));

  const [updated] = await db
    .update(leads)
    .set({
      researchStatus: status,
      ...(safeExtra > 0
        ? { apiCostCents: sql`${leads.apiCostCents} + ${safeExtra}` }
        : {}),
    })
    .where(and(eq(leads.workspaceId, workspaceId), eq(leads.id, leadId)))
    .returning();

  return updated ?? null;
}

export async function addLeadApiCost(
  workspaceId: string,
  leadId: string,
  extraApiCostCents: number
) {
  const safeExtra = Math.max(0, Math.round(extraApiCostCents));
  if (safeExtra === 0) return null;

  const [updated] = await db
    .update(leads)
    .set({
      apiCostCents: sql`${leads.apiCostCents} + ${safeExtra}`,
    })
    .where(and(eq(leads.workspaceId, workspaceId), eq(leads.id, leadId)))
    .returning({ id: leads.id, apiCostCents: leads.apiCostCents });

  return updated ?? null;
}

export async function saveLeadDraftAndComplete(
  workspaceId: string,
  leadId: string,
  data: {
    claim: string | null;
    sourceUrl: string | null;
    sourceSnippet: string | null;
    touch1: string;
    touch2: string;
    touch3: string;
    touch4: string;
    extraApiCostCents: number;
  }
) {
  const hasVerifiedSource = Boolean(data.sourceUrl);
  const nextStatus = hasVerifiedSource ? "ready_for_review" : "no_source";
  const safeExtra = Math.max(0, Math.round(data.extraApiCostCents));

  // Enforce no-source-no-claim invariant right before writing to Postgres too.
  const claimToStore = hasVerifiedSource ? data.claim : null;
  const urlToStore = hasVerifiedSource ? data.sourceUrl : null;
  const snippetToStore = hasVerifiedSource ? data.sourceSnippet : null;
  const verifiedAt = hasVerifiedSource ? new Date() : null;

  await db
    .insert(drafts)
    .values({
      workspaceId,
      leadId,
      claim: claimToStore,
      sourceUrl: urlToStore,
      sourceSnippet: snippetToStore,
      sourceVerifiedAt: verifiedAt,
      touch1: data.touch1,
      touch2: data.touch2,
      touch3: data.touch3,
      touch4: data.touch4,
    })
    .onConflictDoUpdate({
      target: drafts.leadId,
      set: {
        claim: claimToStore,
        sourceUrl: urlToStore,
        sourceSnippet: snippetToStore,
        sourceVerifiedAt: verifiedAt,
        touch1: data.touch1,
        touch2: data.touch2,
        touch3: data.touch3,
        touch4: data.touch4,
        updatedAt: new Date(),
      },
      setWhere: eq(drafts.workspaceId, workspaceId),
    });

  const [updatedLead] = await db
    .update(leads)
    .set({
      researchStatus: nextStatus,
      apiCostCents:
        safeExtra > 0
          ? sql`${leads.apiCostCents} + ${safeExtra}`
          : leads.apiCostCents,
    })
    .where(and(eq(leads.workspaceId, workspaceId), eq(leads.id, leadId)))
    .returning();

  return updatedLead ?? null;
}

export async function updateCampaignStatus(
  workspaceId: string,
  campaignId: string,
  status: "draft" | "cleaning" | "researching" | "ready" | "pushed"
) {
  const [updated] = await db
    .update(campaigns)
    .set({ status })
    .where(
      and(eq(campaigns.workspaceId, workspaceId), eq(campaigns.id, campaignId))
    )
    .returning();

  return updated ?? null;
}

export async function recomputeCampaignResearchStatus(
  workspaceId: string,
  campaignId: string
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
        inArray(leads.researchStatus, ["pending", "researching"])
      )
    );

  if ((remaining?.activeCount ?? 0) === 0) {
    return updateCampaignStatus(workspaceId, campaignId, "ready");
  }

  return null;
}

export async function getCampaignResearchSummary(
  workspaceId: string,
  campaignId: string
) {
  const [row] = await db
    .select({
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
        eq(leads.exclusionStatus, "kept")
      )
    );

  const pending = row?.pending ?? 0;
  const researching = row?.researching ?? 0;
  const readyForReview = row?.ready_for_review ?? 0;
  const noSource = row?.no_source ?? 0;
  const failed = row?.failed ?? 0;

  return {
    pending,
    researching,
    readyForReview,
    noSource,
    failed,
    retryableCount: pending + failed,
    totalApiCostCents: row?.totalApiCostCents ?? 0,
  };
}
