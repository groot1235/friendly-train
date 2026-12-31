"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceSmartleadKeyEncrypted,
} from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import {
  listUnpushedApprovedLeads,
  markLeadsPushedToSmartlead,
} from "@/db/queries/export";
import { decryptSecret } from "@/lib/crypto";
import {
  listSmartleadCampaigns,
  pushLeadsToSmartleadCampaign,
  type SmartleadCampaign,
} from "@/lib/smartlead";
import { pushToSmartleadSchema } from "@/lib/validators/integrations";
import { logEvent } from "@/lib/logger";

export type ListSmartleadCampaignsResult =
  | { ok: true; campaigns: SmartleadCampaign[] }
  | { ok: false; error: string };

export type PushApprovedLeadsResult =
  | {
      ok: true;
      pushedCount: number;
      skippedCount: number;
      failedBatches: number;
    }
  | { ok: false; error: string };

export async function listSmartleadCampaignsAction(): Promise<ListSmartleadCampaignsResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const encrypted = await getWorkspaceSmartleadKeyEncrypted(workspace.id);
    if (!encrypted) {
      return {
        ok: false,
        error: "Smartlead API key is not connected.",
      };
    }

    const apiKey = decryptSecret(encrypted);
    const campaigns = await listSmartleadCampaigns(apiKey);
    return { ok: true, campaigns };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not load Smartlead campaigns.",
    };
  }
}

export async function pushApprovedLeadsAction(input: {
  campaignId: string;
  smartleadCampaignId: string;
}): Promise<PushApprovedLeadsResult> {
  try {
    const parsed = pushToSmartleadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid push request.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const campaign = await getCampaignById(workspace.id, parsed.data.campaignId);
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    const encrypted = await getWorkspaceSmartleadKeyEncrypted(workspace.id);
    if (!encrypted) {
      return {
        ok: false,
        error: "Connect your Smartlead API key in Settings → Integrations first.",
      };
    }

    const unpushedLeads = await listUnpushedApprovedLeads(
      workspace.id,
      campaign.id
    );
    if (unpushedLeads.length === 0) {
      return {
        ok: false,
        error: "No unpushed approved leads are ready to send.",
      };
    }

    const apiKey = decryptSecret(encrypted);
    const pushResult = await pushLeadsToSmartleadCampaign(
      apiKey,
      parsed.data.smartleadCampaignId,
      unpushedLeads.map((lead) => ({
        id: lead.id,
        email: lead.email,
        firstName: lead.firstName,
        lastName: lead.lastName,
        company: lead.company,
        website: lead.website,
        title: lead.title,
        claim: lead.claim ?? null,
        sourceUrl: lead.sourceUrl ?? null,
        touch1: lead.touch1 ?? "",
        touch2: lead.touch2 ?? "",
        touch3: lead.touch3 ?? "",
        touch4: lead.touch4 ?? "",
      }))
    );

    if (pushResult.pushedLeadIds.length > 0) {
      await markLeadsPushedToSmartlead(
        workspace.id,
        campaign.id,
        pushResult.pushedLeadIds,
        parsed.data.smartleadCampaignId
      );
    }

    revalidatePath(`/campaigns/${campaign.id}/export`);
    revalidatePath(`/campaigns/${campaign.id}`);
    revalidatePath("/dashboard");

    if (pushResult.pushedLeadIds.length === 0 && pushResult.failedBatches > 0) {
      logEvent("error", "smartlead.push.partial_failure", {
        workspaceId: workspace.id,
        campaignId: campaign.id,
        pushedCount: pushResult.pushedCount,
        skippedCount: pushResult.skippedCount,
        failedBatches: pushResult.failedBatches,
      });
      return {
        ok: false,
        error: "Smartlead push failed for all batches. Please try again.",
      };
    }

    logEvent(
      pushResult.failedBatches > 0 ? "warn" : "info",
      pushResult.failedBatches > 0
        ? "smartlead.push.partial_failure"
        : "smartlead.push.completed",
      {
        workspaceId: workspace.id,
        campaignId: campaign.id,
        pushedCount: pushResult.pushedCount,
        skippedCount: pushResult.skippedCount,
        failedBatches: pushResult.failedBatches,
      }
    );

    return {
      ok: true,
      pushedCount: pushResult.pushedCount,
      skippedCount: pushResult.skippedCount,
      failedBatches: pushResult.failedBatches,
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not push leads to Smartlead. Please try again.",
    };
  }
}
