import { cache } from "react";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { drafts, leads, workspaces } from "@/db/schema";
import { listCampaignsByWorkspace } from "@/db/queries/campaigns";

async function findWorkspace(clerkOrgId: string) {
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, clerkOrgId))
    .limit(1);
  return workspace;
}

async function resolveWorkspace(clerkOrgId: string) {
  const existing = await findWorkspace(clerkOrgId);
  if (existing) return existing;

  const [inserted] = await db
    .insert(workspaces)
    .values({ clerkOrgId, planStatus: "trial", monthlyQuota: 50 })
    .onConflictDoNothing({ target: workspaces.clerkOrgId })
    .returning();

  // Another request may have created the organization at the same time.
  const workspace = inserted ?? (await findWorkspace(clerkOrgId));
  if (!workspace) throw new Error("Workspace could not be loaded.");
  return workspace;
}

function transientConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && typeof error.code === "string" &&
      /^(08[0-9A-Z]{3}|57P0[123]|53300|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|UND_ERR_(CONNECT_TIMEOUT|SOCKET))$/.test(error.code)) return true;
  if (error instanceof TypeError && error.message === "fetch failed") return true;
  return transientConnectionError(error.cause) ||
    ("sourceError" in error && transientConnectionError(error.sourceError));
}

// React shares this lookup across the layout and page for this request only.
export const getOrCreateWorkspaceByClerkOrgId = cache(async (clerkOrgId: string) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await resolveWorkspace(clerkOrgId);
    } catch (error) {
      if (attempt >= 2 || !transientConnectionError(error)) throw error;
      await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }
});

export async function getWorkspaceDashboardStats(workspaceId: string) {
  const [counts] = await db
    .select({
      approvedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
      rejectedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'rejected')::int`,
    })
    .from(leads)
    .where(eq(leads.workspaceId, workspaceId));

  const workspaceCampaigns = await listCampaignsByWorkspace(workspaceId);

  const approvedCount = counts?.approvedCount ?? 0;
  const rejectedCount = counts?.rejectedCount ?? 0;
  const reviewedTotal = approvedCount + rejectedCount;
  const approvalRate =
    reviewedTotal > 0 ? Math.round((approvedCount / reviewedTotal) * 100) : null;

  return {
    approvedCount,
    rejectedCount,
    totalCampaigns: workspaceCampaigns.length,
    approvalRate,
    campaigns: workspaceCampaigns,
  };
}

export async function setWorkspaceSmartleadKey(
  workspaceId: string,
  encryptedKey: string | null
) {
  const [updated] = await db
    .update(workspaces)
    .set({
      smartleadApiKeyEncrypted: encryptedKey,
    })
    .where(eq(workspaces.id, workspaceId))
    .returning({ id: workspaces.id });

  return updated ?? null;
}

export async function getWorkspaceSmartleadKeyStatus(workspaceId: string) {
  const [row] = await db
    .select({
      hasKey: sql<boolean>`${workspaces.smartleadApiKeyEncrypted} is not null and ${workspaces.smartleadApiKeyEncrypted} <> ''`,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  return { connected: Boolean(row?.hasKey) };
}

export async function getWorkspaceSmartleadKeyEncrypted(workspaceId: string) {
  const [row] = await db
    .select({
      encryptedKey: workspaces.smartleadApiKeyEncrypted,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  return row?.encryptedKey ?? null;
}

export async function updateWorkspaceBilling(
  workspaceId: string,
  data: {
    planStatus: "trial" | "active" | "paused" | "canceled";
    monthlyQuota?: number;
    dodoCustomerId?: string | null;
    dodoSubscriptionId?: string | null;
  }
) {
  // Data ownership invariant: never delete workspace, campaigns, leads, drafts, or source URLs.
  const [updated] = await db
    .update(workspaces)
    .set({
      planStatus: data.planStatus,
      ...(data.monthlyQuota !== undefined
        ? { monthlyQuota: data.monthlyQuota }
        : {}),
      ...(data.dodoCustomerId !== undefined
        ? { dodoCustomerId: data.dodoCustomerId }
        : {}),
      ...(data.dodoSubscriptionId !== undefined
        ? { dodoSubscriptionId: data.dodoSubscriptionId }
        : {}),
    })
    .where(eq(workspaces.id, workspaceId))
    .returning();

  return updated ?? null;
}

export async function getWorkspaceByDodoSubscriptionId(subscriptionId: string) {
  const [row] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.dodoSubscriptionId, subscriptionId))
    .limit(1);

  return row ?? null;
}

export async function getWorkspaceQuotaSnapshot(workspaceId: string) {
  const [workspace] = await db
    .select({
      planStatus: workspaces.planStatus,
      monthlyQuota: workspaces.monthlyQuota,
      dodoCustomerId: workspaces.dodoCustomerId,
      dodoSubscriptionId: workspaces.dodoSubscriptionId,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  const [counts] = await db
    .select({
      approvedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
      needsReviewCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} in ('ready_for_review', 'no_source') and ${leads.reviewStatus} = 'needs_review' and ${drafts.id} is not null)::int`,
    })
    .from(leads)
    .leftJoin(
      drafts,
      and(eq(drafts.leadId, leads.id), eq(drafts.workspaceId, workspaceId))
    )
    .where(eq(leads.workspaceId, workspaceId));

  const monthlyQuota = workspace?.monthlyQuota ?? 50;
  const approvedCount = counts?.approvedCount ?? 0;
  const needsReviewCount = counts?.needsReviewCount ?? 0;

  return {
    planStatus: workspace?.planStatus ?? "trial",
    monthlyQuota,
    approvedCount,
    needsReviewCount,
    remainingQuota: Math.max(0, monthlyQuota - approvedCount),
    dodoCustomerId: workspace?.dodoCustomerId ?? null,
    dodoSubscriptionId: workspace?.dodoSubscriptionId ?? null,
  };
}

export interface DashboardCampaignRow {
  id: string;
  name: string;
  status: "draft" | "cleaning" | "researching" | "ready" | "pushed";
  createdAt: string;
  totalRows: number;
  keptRows: number;
  droppedRows: number;
  pendingResearchCount: number;
  researchingCount: number;
  researchCompletedCount: number;
  failedResearchCount: number;
  readyForReviewCount: number;
  noSourceCount: number;
  needsReviewCount: number;
  approvedCount: number;
  rejectedCount: number;
  pushedCount: number;
  unpushedApprovedCount: number;
}

export interface DashboardOverview {
  planStatus: "trial" | "active" | "paused" | "canceled";
  approvalLimit: number;
  totalCampaigns: number;
  researchingCampaigns: number;
  campaignsNeedingReview: number;
  needsReviewCount: number;
  approvedCount: number;
  rejectedCount: number;
  reviewedCount: number;
  approvalRate: number | null;
  failedResearchLeads: number;
  campaigns: DashboardCampaignRow[];
}

export async function getWorkspaceDashboardOverview(
  workspaceId: string
): Promise<DashboardOverview> {
  const [workspace] = await db
    .select({
      planStatus: workspaces.planStatus,
      monthlyQuota: workspaces.monthlyQuota,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  const campaignRows = await listCampaignsByWorkspace(workspaceId);

  const aggRows =
    campaignRows.length === 0
      ? []
      : await db
          .select({
            campaignId: leads.campaignId,
            pendingResearchCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} = 'pending')::int`,
            researchingCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} = 'researching')::int`,
            researchCompletedCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} in ('ready_for_review', 'no_source'))::int`,
            failedResearchCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} = 'failed')::int`,
            readyForReviewCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} = 'ready_for_review')::int`,
            noSourceCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} = 'no_source')::int`,
            needsReviewCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.researchStatus} in ('ready_for_review', 'no_source') and ${leads.reviewStatus} = 'needs_review' and ${drafts.id} is not null)::int`,
            approvedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'approved')::int`,
            rejectedCount: sql<number>`count(*) filter (where ${leads.reviewStatus} = 'rejected')::int`,
            pushedCount: sql<number>`count(*) filter (where ${leads.pushedToSmartleadAt} is not null)::int`,
            unpushedApprovedCount: sql<number>`count(*) filter (where ${leads.exclusionStatus} = 'kept' and ${leads.reviewStatus} = 'approved' and ${leads.pushedToSmartleadAt} is null)::int`,
          })
          .from(leads)
          .leftJoin(
            drafts,
            and(
              eq(drafts.leadId, leads.id),
              eq(drafts.workspaceId, workspaceId)
            )
          )
          .where(eq(leads.workspaceId, workspaceId))
          .groupBy(leads.campaignId);

  const aggMap = new Map(aggRows.map((row) => [row.campaignId, row]));

  let needsReviewCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let failedResearchLeads = 0;
  let researchingCampaigns = 0;
  let campaignsNeedingReview = 0;

  const campaigns: DashboardCampaignRow[] = campaignRows.map((campaign) => {
    const agg = aggMap.get(campaign.id);
    const row: DashboardCampaignRow = {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      createdAt: campaign.createdAt.toISOString(),
      totalRows: campaign.totalRows,
      keptRows: campaign.keptRows,
      droppedRows: campaign.droppedRows,
      pendingResearchCount: agg?.pendingResearchCount ?? 0,
      researchingCount: agg?.researchingCount ?? 0,
      researchCompletedCount: agg?.researchCompletedCount ?? 0,
      failedResearchCount: agg?.failedResearchCount ?? 0,
      readyForReviewCount: agg?.readyForReviewCount ?? 0,
      noSourceCount: agg?.noSourceCount ?? 0,
      needsReviewCount: agg?.needsReviewCount ?? 0,
      approvedCount: agg?.approvedCount ?? 0,
      rejectedCount: agg?.rejectedCount ?? 0,
      pushedCount: agg?.pushedCount ?? 0,
      unpushedApprovedCount: agg?.unpushedApprovedCount ?? 0,
    };

    needsReviewCount += row.needsReviewCount;
    approvedCount += row.approvedCount;
    rejectedCount += row.rejectedCount;
    failedResearchLeads += row.failedResearchCount;
    if (row.status === "researching") researchingCampaigns += 1;
    if (row.needsReviewCount > 0) campaignsNeedingReview += 1;

    return row;
  });

  const reviewedCount = approvedCount + rejectedCount;
  const approvalRate =
    reviewedCount > 0 ? Math.round((approvedCount / reviewedCount) * 100) : null;

  return {
    planStatus: workspace?.planStatus ?? "trial",
    approvalLimit: workspace?.monthlyQuota ?? 50,
    totalCampaigns: campaigns.length,
    researchingCampaigns,
    campaignsNeedingReview,
    needsReviewCount,
    approvedCount,
    rejectedCount,
    reviewedCount,
    approvalRate,
    failedResearchLeads,
    campaigns,
  };
}
