"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import {
  ApprovalError,
  bulkApproveLeads,
  updateDraftTouches,
  updateLeadReviewStatus,
} from "@/db/queries/review";
import {
  bulkApproveSchema,
  reviewLeadActionSchema,
  saveDraftEditsSchema,
  type BulkApproveInput,
  type ReviewLeadInput,
  type SaveDraftEditsInput,
} from "@/lib/validators/review";

export type ReviewLeadActionResult =
  | {
      ok: true;
      reviewStatus: "approved" | "rejected" | "needs_review";
      rejectionReason: string | null;
    }
  | { ok: false; error: string };

export type SaveDraftEditsResult =
  | { ok: true; editedAt: string }
  | { ok: false; error: string };

export type BulkApproveResult =
  | { ok: true; updatedCount: number }
  | { ok: false; error: string };

function revalidateReviewRoutes(campaignId: string) {
  revalidatePath(`/campaigns/${campaignId}/review`);
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath("/dashboard");
  revalidatePath("/", "layout");
}

export async function reviewLeadAction(
  input: ReviewLeadInput,
): Promise<ReviewLeadActionResult> {
  try {
    const parsed = reviewLeadActionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid review input.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const updated = await updateLeadReviewStatus(
      workspace.id,
      parsed.data.campaignId,
      parsed.data.leadId,
      parsed.data.decision,
      parsed.data.rejectionReason,
    );

    if (!updated) {
      return { ok: false, error: "Lead not found in this campaign." };
    }

    revalidateReviewRoutes(parsed.data.campaignId);

    return {
      ok: true,
      reviewStatus: updated.reviewStatus,
      rejectionReason: updated.rejectionReason,
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError || error instanceof ApprovalError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not save review decision. Please try again.",
    };
  }
}

export async function saveDraftEditsAction(
  input: SaveDraftEditsInput,
): Promise<SaveDraftEditsResult> {
  try {
    const parsed = saveDraftEditsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid draft edit input.",
      };
    }

    const { userId, orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const updated = await updateDraftTouches(
      workspace.id,
      parsed.data.campaignId,
      parsed.data.leadId,
      userId,
      {
        touch1: parsed.data.touch1,
        touch2: parsed.data.touch2,
        touch3: parsed.data.touch3,
        touch4: parsed.data.touch4,
      },
    );

    if (!updated) {
      return { ok: false, error: "Draft not found for this lead." };
    }

    revalidateReviewRoutes(parsed.data.campaignId);

    return {
      ok: true,
      editedAt: (updated.editedAt ?? new Date()).toISOString(),
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError || error instanceof ApprovalError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not save draft edits. Please try again.",
    };
  }
}

export async function bulkApproveAction(
  input: BulkApproveInput,
): Promise<BulkApproveResult> {
  try {
    const parsed = bulkApproveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid bulk approve input.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const { updatedCount } = await bulkApproveLeads(
      workspace.id,
      parsed.data.campaignId,
      parsed.data.leadIds,
    );

    revalidateReviewRoutes(parsed.data.campaignId);

    return { ok: true, updatedCount };
  } catch (error) {
    if (error instanceof WorkspaceAuthError || error instanceof ApprovalError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not bulk approve leads. Please try again.",
    };
  }
}
