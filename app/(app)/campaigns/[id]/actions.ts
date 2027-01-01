"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import {
  researchBudget,
  beginResearch,
  abandonQueued,
  getPendingKeptLeadsForCampaign,
} from "@/db/queries/leads";
import { campaignIdSchema } from "@/lib/validators/campaigns";
import { tasks } from "@trigger.dev/sdk";
import { dispatchFailure } from "@/lib/research/dispatch";
import type { startCampaignResearch } from "@/src/trigger/research";

export type StartResearchResult =
  | { ok: true; queuedCount: number }
  | { ok: false; error: string; kind?: "uncertain" | "limit" };

export async function startResearchAction(
  campaignId: string,
): Promise<StartResearchResult> {
  let dispatch: [string, string, string] | undefined;
  let stage = "authentication";
  try {
    const parsedId = campaignIdSchema.safeParse(campaignId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid campaign ID." };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    stage = "workspace";
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    stage = "campaign";
    const campaign = await getCampaignById(workspace.id, parsedId.data);
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    stage = "leads";
    const pendingLeads = await getPendingKeptLeadsForCampaign(
      workspace.id,
      campaign.id,
    );
    if (campaign.status !== "researching" && pendingLeads.length === 0) {
      // Background workers may have finished since the page was rendered.
      revalidatePath(`/campaigns/${campaign.id}`);
      revalidatePath("/dashboard");
      return { ok: true, queuedCount: 0 };
    }

    stage = "quota";
    const quota = await getWorkspaceQuotaSnapshot(workspace.id);
    if (quota.planStatus === "paused" || quota.planStatus === "canceled") {
      return {
        ok: false,
        error: `Your workspace plan is ${quota.planStatus}. Reactivate in Settings → Billing to start new research. (Existing reviews and CSV exports remain unlocked.)`,
      };
    }

    if (quota.approvedCount >= quota.monthlyQuota) {
      return {
        ok: false,
        kind: "limit",
        error: `Approval limit reached (${quota.approvedCount} / ${quota.monthlyQuota} approved leads). Check Settings → Billing for renewal or upgrade options.`,
      };
    }

    if (
      workspace.spendPeriod?.getTime() === workspace.periodStart?.getTime() &&
      workspace.researchSpend >=
        researchBudget(workspace.planStatus === "trial")
    )
      return {
        ok: false,
        error:
          "Workspace research spending safeguard reached. Contact support for review.",
        kind: "limit",
      };
    const secret = process.env.TRIGGER_SECRET_KEY;
    if (
      !secret?.trim() ||
      secret !== secret.trim() ||
      (process.env.VERCEL_ENV === "production" &&
        !secret.startsWith("tr_prod_"))
    ) {
      console.warn("research.dispatch_failed", { stage: "configuration" });
      return {
        ok: false,
        error:
          "Research queue configuration error. Check the Trigger.dev secret key for this environment.",
      };
    }
    const run = crypto.randomUUID();
    dispatch = [workspace.id, campaign.id, run];
    const queuedCount = await beginResearch(...dispatch);
    if (!queuedCount) {
      revalidatePath("/campaigns/" + campaign.id);
      return { ok: true, queuedCount: 0 };
    }
    stage = "trigger";
    await tasks.trigger<typeof startCampaignResearch>(
      "start-campaign-research",
      {
        workspaceId: workspace.id,
        campaignId: campaign.id,
        run,
      },
      {
        idempotencyKey: "research-" + run,
        idempotencyKeyTTL: "30s",
      },
    );

    try {
      revalidatePath(`/campaigns/${campaign.id}`);
      revalidatePath("/dashboard");
    } catch {
      console.warn("research.refresh_failed");
    }

    return { ok: true, queuedCount };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    const status =
      error instanceof Error && "status" in error ? error.status : null;
    const rejected =
      typeof status === "number" &&
      [400, 401, 403, 404, 422, 429].includes(status);
    if (stage === "trigger" && dispatch && rejected)
      await abandonQueued(...dispatch).catch(() => {});
    if (stage === "trigger" && !rejected)
      return { ok: false, kind: "uncertain", error: dispatchFailure(error) };
    console.warn("research.dispatch_failed", {
      stage,
      status:
        typeof status === "number" &&
        Number.isInteger(status) &&
        status >= 100 &&
        status <= 599
          ? status
          : null,
    });
    return {
      ok: false,
      error:
        stage === "trigger"
          ? dispatchFailure(error)
          : "Could not load campaign or workspace details. Refresh the page and try again.",
    };
  }
}
