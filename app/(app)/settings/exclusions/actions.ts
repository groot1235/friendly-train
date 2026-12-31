"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { addExclusionsBulk, deleteExclusion } from "@/db/queries/exclusions";
import {
  addExclusionsSchema,
  deleteExclusionSchema,
  parseExclusionsInput,
} from "@/lib/validators/exclusions";

export type AddExclusionsResult =
  | { ok: true; insertedCount: number; skippedCount: number; invalid: string[] }
  | { ok: false; error: string };

export type DeleteExclusionResult = { ok: true } | { ok: false; error: string };

export async function addExclusionsAction(input: {
  rawInput: string;
  reason?: string;
}): Promise<AddExclusionsResult> {
  try {
    const parsed = addExclusionsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid exclusion input.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const { items, invalid } = parseExclusionsInput(parsed.data.rawInput);
    if (items.length === 0) {
      return {
        ok: false,
        error:
          invalid.length > 0
            ? `No valid emails or domains found (invalid: ${invalid.slice(0, 3).join(", ")}).`
            : "Enter at least one valid email address or domain.",
      };
    }

    const { insertedCount } = await addExclusionsBulk(
      workspace.id,
      items,
      parsed.data.reason,
    );

    revalidatePath("/settings/exclusions");

    return {
      ok: true,
      insertedCount,
      skippedCount: items.length - insertedCount,
      invalid,
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not save exclusions. Please try again.",
    };
  }
}

export async function deleteExclusionAction(input: {
  exclusionId: string;
}): Promise<DeleteExclusionResult> {
  try {
    const parsed = deleteExclusionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid exclusion ID.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const deleted = await deleteExclusion(
      workspace.id,
      parsed.data.exclusionId,
    );
    if (!deleted) {
      return { ok: false, error: "Exclusion entry not found." };
    }

    revalidatePath("/settings/exclusions");

    return { ok: true };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not remove exclusion. Please try again.",
    };
  }
}
