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

export function transientConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (
    "code" in error &&
    typeof error.code === "string" &&
    /^(0800[136]|57P0[123]|53300|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|UND_ERR_(CONNECT_TIMEOUT|SOCKET))$/.test(
      error.code,
    )
  )
    return true;
  if (error.name === "TimeoutError") return true;
  return (
    transientConnectionError(error.cause) ||
    ("sourceError" in error && transientConnectionError(error.sourceError))
  );
}

// Do not let Drizzle's SQL and parameter-bearing errors escape server renders or job steps.
export async function workspaceRead<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    console.warn("workspace.read_failed", {
      transient: transientConnectionError(error),
    });
    throw new Error("Workspace data unavailable");
  }
}

// React shares this lookup across the layout and page for this request only.
export const getOrCreateWorkspaceByClerkOrgId = cache(
  async (clerkOrgId: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await resolveWorkspace(clerkOrgId);
      } catch (error) {
        const transient = transientConnectionError(error);
        const cause = error instanceof Error ? error.cause : null;
        const code =
          cause instanceof Error &&
          "code" in cause &&
          typeof cause.code === "string" &&
          /^(?:[0-9A-Z]{5}|ECONNRESET|ETIMEDOUT)$/.test(cause.code)
            ? cause.code
            : "unclassified";
        console.warn("workspace.lookup", { attempt, transient, code });
        if (attempt >= 2 || !transient)
          throw new Error("Workspace temporarily unavailable");
        await new Promise((resolve) =>
          setTimeout(resolve, 300 * (attempt + 1)),
        );
      }
    }
  },
);

export async function setWorkspaceSmartleadKey(
  workspaceId: string,
  encryptedKey: string | null,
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

export const getWorkspaceQuotaSnapshot = cache(async (workspaceId: string) => {
  const {
    rows: [row],
  } = await db.execute<{
    plan_status: "trial" | "active" | "paused" | "canceled";
    used: number;
    capacity: number;
    available: boolean;
    pending: number;
    period_end: string | null;
    billing_state: string | null;
    cancel_scheduled: boolean;
    reconcile_usage: boolean;
    dodo_customer_id: string | null;
    dodo_subscription_id: string | null;
  }>(sql`select w.plan_status,w.period_end,w.billing_state,w.cancel_scheduled,w.reconcile_usage,
    w.dodo_customer_id,w.dodo_subscription_id,q.*,
    (select count(*)::int from leads l join drafts d on d.lead_id=l.id and d.workspace_id=w.id
     where l.workspace_id=w.id and l.exclusion_status='kept' and l.research_status in ('ready_for_review','no_source')
     and l.review_status='needs_review') pending
    from workspaces w cross join lateral workspace_allowance(w,now()) q where w.id=${workspaceId}`);
  if (!row) throw new Error("Workspace unavailable");
  const remainingQuota = row.available
    ? Math.max(0, row.capacity - row.used)
    : 0;
  const end =
    row.period_end &&
    new Date(row.period_end).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const detail = row.reconcile_usage
    ? "Usage needs reconciliation"
    : !row.available
      ? row.plan_status === "active"
        ? "Period ended · awaiting verification"
        : (row.billing_state || row.plan_status).replaceAll("_", " ")
      : end
        ? (row.cancel_scheduled ? "Ends " : "Renews ") + end + " UTC"
        : "Lifetime trial";
  return {
    planStatus:
      !row.available && row.plan_status === "active"
        ? ("paused" as const)
        : row.plan_status,
    monthlyQuota: row.capacity,
    approvedCount: row.used,
    remainingQuota,
    needsReviewCount: row.pending,
    label:
      detail + " · " + remainingQuota.toLocaleString("en-US") + " remaining",
    dodoCustomerId: row.dodo_customer_id,
    dodoSubscriptionId: row.dodo_subscription_id,
  };
});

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
  usage: number;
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
  workspaceId: string,
): Promise<DashboardOverview> {
  const [workspace, campaignRows] = await Promise.all([
    getWorkspaceQuotaSnapshot(workspaceId),
    listCampaignsByWorkspace(workspaceId),
  ]);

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
            unpushedApprovedCount: sql<number>`count(*) filter(where pushable(leads))::int`,
          })
          .from(leads)
          .leftJoin(
            drafts,
            and(
              eq(drafts.leadId, leads.id),
              eq(drafts.workspaceId, workspaceId),
            ),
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
    reviewedCount > 0
      ? Math.round((approvedCount / reviewedCount) * 100)
      : null;

  return {
    planStatus: workspace?.planStatus ?? "trial",
    approvalLimit: workspace.monthlyQuota,
    usage: workspace.approvedCount,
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
