"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceSmartleadKeyEncrypted,
} from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";
import {
  claimPush,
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
    return {
      ok: true,
      campaigns: campaigns.filter((c) =>
        ["DRAFT", "PAUSED"].includes(c.status.toUpperCase()),
      ),
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not load Smartlead campaigns.",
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

    const campaign = await getCampaignById(
      workspace.id,
      parsed.data.campaignId,
    );
    if (!campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    const encrypted = await getWorkspaceSmartleadKeyEncrypted(workspace.id);
    if (!encrypted) {
      return {
        ok: false,
        error:
          "Connect your Smartlead API key in Settings → Integrations first.",
      };
    }

    const unpushedLeads = await listUnpushedApprovedLeads(
      workspace.id,
      campaign.id,
    );
    if (unpushedLeads.length === 0) {
      return {
        ok: false,
        error: "No unpushed approved leads are ready to send.",
      };
    }

    const apiKey = decryptSecret(encrypted);
    const dest = parsed.data.smartleadCampaignId;
    const pushResult = {
      pushedCount: 0,
      failedBatches: 0,
      skippedCount: 0,
      pushedLeadIds: [] as string[],
    };
    for (const candidate of unpushedLeads) {
      const target = (await listSmartleadCampaigns(apiKey)).find(
        (c) => String(c.id) === dest,
      );
      if (!target || !["DRAFT", "PAUSED"].includes(target.status.toUpperCase()))
        return {
          ok: false,
          error:
            "Choose a draft or paused Smartlead campaign. Check any previous uploads before continuing.",
        };
      const token = crypto.randomUUID();
      const lead = await claimPush(
        workspace.id,
        campaign.id,
        candidate.id,
        token,
        dest,
      );
      if (!lead) continue;
      const result = await pushLeadsToSmartleadCampaign(apiKey, dest, [lead]);
      if (result.pushedLeadIds.includes(lead.id)) {
        await markLeadsPushedToSmartlead(
          workspace.id,
          campaign.id,
          lead.id,
          token,
          dest,
        );
        pushResult.pushedLeadIds.push(lead.id);
        pushResult.pushedCount++;
      } else {
        pushResult.failedBatches += result.failedBatches;
        pushResult.skippedCount += result.skippedCount;
        if (result.failedBatches) break;
      }
    }

    revalidatePath(`/campaigns/${campaign.id}/export`);
    revalidatePath(`/campaigns/${campaign.id}`);
    revalidatePath("/dashboard");

    if (pushResult.pushedLeadIds.length === 0 && pushResult.failedBatches > 0) {
      logEvent("error", "smartlead.push.partial_failure", {
        pushedCount: pushResult.pushedCount,
        skippedCount: pushResult.skippedCount,
        failedBatches: pushResult.failedBatches,
      });
      return {
        ok: false,
        error:
          "Upload unconfirmed. Check Smartlead before asking support to release the lead.",
      };
    }

    logEvent(
      pushResult.failedBatches > 0 ? "warn" : "info",
      pushResult.failedBatches > 0
        ? "smartlead.push.partial_failure"
        : "smartlead.push.completed",
      {
        pushedCount: pushResult.pushedCount,
        skippedCount: pushResult.skippedCount,
        failedBatches: pushResult.failedBatches,
      },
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
      error: "Check Smartlead and the integration key before trying again.",
    };
  }
}
