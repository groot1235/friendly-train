import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { drafts, leads } from "@/db/schema";
import type { RejectionReason } from "@/lib/validators/review";

export async function listReviewLeadsForCampaign(
  workspaceId: string,
  campaignId: string,
) {
  return db
    .select({
      id: leads.id,
      campaignId: leads.campaignId,
      email: leads.email,
      firstName: leads.firstName,
      lastName: leads.lastName,
      company: leads.company,
      title: leads.title,
      website: leads.website,
      researchStatus: leads.researchStatus,
      reviewStatus: leads.reviewStatus,
      rejectionReason: leads.rejectionReason,
      apiCostCents: leads.apiCostCents,
      createdAt: leads.createdAt,
      draftId: drafts.id,
      claim: drafts.claim,
      sourceUrl: drafts.sourceUrl,
      sourceSnippet: drafts.sourceSnippet,
      sourceVerifiedAt: drafts.sourceVerifiedAt,
      touch1: drafts.touch1,
      touch2: drafts.touch2,
      touch3: drafts.touch3,
      touch4: drafts.touch4,
      editedByUserId: drafts.editedByUserId,
      editedAt: drafts.editedAt,
    })
    .from(leads)
    .innerJoin(
      drafts,
      and(eq(drafts.leadId, leads.id), eq(drafts.workspaceId, workspaceId)),
    )
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
        inArray(leads.researchStatus, ["ready_for_review", "no_source"]),
      ),
    )
    .orderBy(asc(leads.createdAt), asc(leads.id));
}

export async function updateLeadReviewStatus(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  decision: "approved" | "rejected" | "needs_review",
  rejectionReason?: RejectionReason | null,
) {
  if (decision === "approved") {
    await bulkApproveLeads(workspaceId, campaignId, [leadId]);
    return { reviewStatus: decision, rejectionReason: null };
  }
  const storedReason =
    decision === "rejected" ? (rejectionReason ?? "other") : null;

  const [updated] = await db
    .update(leads)
    .set({
      reviewStatus: decision,
      rejectionReason: storedReason,
    })
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.id, leadId),
        eq(leads.exclusionStatus, "kept"),
        inArray(leads.researchStatus, ["ready_for_review", "no_source"]),
      ),
    )
    .returning();

  return updated ?? null;
}

export async function updateDraftTouches(
  workspaceId: string,
  campaignId: string,
  leadId: string,
  userId: string,
  touches: {
    touch1: string;
    touch2: string;
    touch3: string;
    touch4: string;
  },
) {
  // Confirm lead belongs to this workspace and campaign before mutating draft.
  const [leadRow] = await db
    .select({ id: leads.id })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.id, leadId),
      ),
    )
    .limit(1);

  if (!leadRow) {
    return null;
  }

  // Strictly update touch1..touch4 and edit metadata only.
  // Never mutate claim, sourceUrl, or sourceSnippet so proof integrity is preserved.
  const editedAt = new Date();
  const [updated] = await db
    .update(drafts)
    .set({
      touch1: touches.touch1,
      touch2: touches.touch2,
      touch3: touches.touch3,
      touch4: touches.touch4,
      editedByUserId: userId,
      editedAt,
    })
    .where(and(eq(drafts.workspaceId, workspaceId), eq(drafts.leadId, leadId)))
    .returning({
      id: drafts.id,
      leadId: drafts.leadId,
      touch1: drafts.touch1,
      touch2: drafts.touch2,
      touch3: drafts.touch3,
      touch4: drafts.touch4,
      editedByUserId: drafts.editedByUserId,
      editedAt: drafts.editedAt,
    });

  return updated ?? null;
}

export class ApprovalError extends Error {}

export async function bulkApproveLeads(
  workspaceId: string,
  campaignId: string,
  leadIds: string[],
) {
  if (leadIds.length === 0) {
    return { updatedCount: 0 };
  }

  const ids = [...new Set(leadIds)];
  const { rows } = await db.execute<{ problem: string | null }>(sql`
    select approve_leads(${workspaceId},${campaignId},string_to_array(${ids.join(",")}, ',')::uuid[]) as problem
  `);
  if (rows[0].problem) throw new ApprovalError(rows[0].problem);
  return { updatedCount: ids.length };
}

export async function getCampaignReviewCounts(
  workspaceId: string,
  campaignId: string,
) {
  const [row] = await db
    .select({
      needsReview: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'needs_review')::int`,
      approved: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
      rejected: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'rejected')::int`,
      noSource: sql<number>`count(*) filter (where ${leads.researchStatus} = 'no_source')::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(leads)
    .where(
      and(
        eq(leads.workspaceId, workspaceId),
        eq(leads.campaignId, campaignId),
        eq(leads.exclusionStatus, "kept"),
        inArray(leads.researchStatus, ["ready_for_review", "no_source"]),
      ),
    );

  return {
    needsReview: row?.needsReview ?? 0,
    approved: row?.approved ?? 0,
    rejected: row?.rejected ?? 0,
    noSource: row?.noSource ?? 0,
    total: row?.total ?? 0,
  };
}
