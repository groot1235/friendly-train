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
  getPendingKeptLeadsForCampaign,
} from "@/db/queries/leads";
import { campaignIdSchema } from "@/lib/validators/campaigns";
import { tasks } from "@trigger.dev/sdk";
import { dispatchFailure } from "@/lib/research/dispatch";
import type { startCampaignResearch } from "@/src/trigger/research";

export type StartResearchResult =
  | { ok: true; queuedCount: number }
  | { ok: false; error: string };

export async function startResearchAction(
  campaignId: string,
): Promise<StartResearchResult> {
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
        error: `Approval limit reached (${quota.approvedCount} / ${quota.monthlyQuota} approved leads). Check Settings → Billing for renewal or upgrade options.`,
      };
    }

    stage = "campaign";
    const campaign = await getCampaignById(workspace.id, parsedId.data);
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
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
    stage = "leads";
    const pendingLeads = await getPendingKeptLeadsForCampaign(
      workspace.id,
      campaign.id,
    );
    if (pendingLeads.length === 0) {
      return {
        ok: false,
        error: "No pending or failed kept leads remain to research.",
      };
    }

    stage = "trigger";
    await tasks.trigger<typeof startCampaignResearch>(
      "start-campaign-research",
      {
        workspaceId: workspace.id,
        campaignId: campaign.id,
        run: crypto.randomUUID(),
      },
      {
        idempotencyKey: "research-" + workspace.id + "-" + campaign.id,
        idempotencyKeyTTL: "30s",
      },
    );

    try {
      revalidatePath(`/campaigns/${campaign.id}`);
      revalidatePath("/dashboard");
    } catch {
      console.warn("research.refresh_failed");
    }

    return { ok: true, queuedCount: pendingLeads.length };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    const status =
      error instanceof Error && "status" in error ? error.status : null;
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
