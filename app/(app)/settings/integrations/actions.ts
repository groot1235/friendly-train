"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  setWorkspaceSmartleadKey,
} from "@/db/queries/workspaces";
export type DisconnectSmartleadKeyResult =
  { ok: true } | { ok: false; error: string };

export async function disconnectSmartleadKeyAction(): Promise<DisconnectSmartleadKeyResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    await setWorkspaceSmartleadKey(workspace.id, null);
    revalidatePath("/settings/integrations");

    return { ok: true };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Could not disconnect Smartlead API key.",
    };
  }
}
