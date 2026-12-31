"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import { getPendingKeptLeadsForCampaign } from "@/db/queries/leads";
import { campaignIdSchema } from "@/lib/validators/campaigns";
import { campaignResearchStarted, inngest } from "@/inngest/client";

export type StartResearchResult =
  | { ok: true; queuedCount: number }
  | { ok: false; error: string };

export async function startResearchAction(
  campaignId: string
): Promise<StartResearchResult> {
  try {
    const parsedId = campaignIdSchema.safeParse(campaignId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid campaign ID." };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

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
        error: `Monthly quota reached (${quota.approvedCount} / ${quota.monthlyQuota} approved leads). Upgrade in Settings → Billing to continue.`,
      };
    }

    const campaign = await getCampaignById(workspace.id, parsedId.data);
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    const pendingLeads = await getPendingKeptLeadsForCampaign(
      workspace.id,
      campaign.id
    );
    if (pendingLeads.length === 0) {
      return {
        ok: false,
        error: "No pending or failed kept leads remain to research.",
      };
    }

    await inngest.send(
      campaignResearchStarted.create({
        workspaceId: workspace.id,
        campaignId: campaign.id,
      })
    );

    revalidatePath(`/campaigns/${campaign.id}`);
    revalidatePath("/dashboard");

    return { ok: true, queuedCount: pendingLeads.length };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not start research job. Please try again.",
    };
  }
}
