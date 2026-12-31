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
import { campaignResearchStarted, inngest } from "@/inngest/client";

export type StartResearchResult =
  | { ok: true; queuedCount: number }
  | { ok: false; error: string };

export async function startResearchAction(
  campaignId: string,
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
        error: `Approval limit reached (${quota.approvedCount} / ${quota.monthlyQuota} approved leads). Check Settings → Billing for renewal or upgrade options.`,
      };
    }

    const campaign = await getCampaignById(workspace.id, parsedId.data);
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    if (!process.env.TAVILY_API_KEY || !process.env.OPENROUTER_API_KEY?.trim())
      return {
        ok: false,
        error:
          "Research is unavailable. Ask support to configure Tavily and OpenRouter.",
      };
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
    if (
      process.env.NODE_ENV === "production" &&
      (!process.env.INNGEST_SIGNING_KEY || !process.env.INNGEST_EVENT_KEY)
    )
      return {
        ok: false,
        error: "Research queue unavailable. Ask support to check Inngest.",
      };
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

    await inngest.send(
      campaignResearchStarted.create({
        workspaceId: workspace.id,
        run: crypto.randomUUID(),
        campaignId: campaign.id,
      }),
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
