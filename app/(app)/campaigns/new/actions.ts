"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { getWorkspaceExclusionSets } from "@/db/queries/exclusions";
import {
  createCampaignWithLeads,
  getAlreadyContactedEmails,
} from "@/db/queries/campaigns";
import { classifyCsvLeads } from "@/lib/csv-cleanup";
import {
  createCampaignWithLeadsSchema,
  type CampaignContextInput,
  type ColumnMapping,
  type CsvRow,
} from "@/lib/validators/campaigns";

export type CreateCampaignResult =
  | { ok: true; campaignId: string }
  | { ok: false; error: string };

export async function createCampaignAction(input: {
  context: CampaignContextInput;
  mapping: ColumnMapping;
  rows: CsvRow[];
}): Promise<CreateCampaignResult> {
  try {
    const parsed = createCampaignWithLeadsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error:
          parsed.error.issues[0]?.message ??
          "Invalid campaign or CSV upload data.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    // Re-run classification authoritatively on the server so exclusions and
    // already-contacted checks can never be bypassed by the client.
    const [exclusionSets, alreadyContacted] = await Promise.all([
      getWorkspaceExclusionSets(workspace.id),
      getAlreadyContactedEmails(workspace.id),
    ]);

    const { leads, summary } = classifyCsvLeads(
      parsed.data.rows,
      parsed.data.mapping,
      alreadyContacted,
      exclusionSets,
    );

    const campaign = await createCampaignWithLeads(workspace.id, {
      context: parsed.data.context,
      leads,
      summary,
    });

    revalidatePath("/dashboard");

    return { ok: true, campaignId: campaign.id };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not create campaign. Please try again.",
    };
  }
}
