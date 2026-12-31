"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceContext, WorkspaceAuthError } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceSmartleadKeyEncrypted,
  setWorkspaceSmartleadKey,
} from "@/db/queries/workspaces";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";
import { listSmartleadCampaigns } from "@/lib/smartlead";
import {
  saveSmartleadKeySchema,
  type SaveSmartleadKeyInput,
} from "@/lib/validators/integrations";

export type SaveSmartleadKeyResult =
  | { ok: true; maskedHint: string }
  | { ok: false; error: string };

export type TestSmartleadKeyResult =
  | { ok: true; campaignCount: number }
  | { ok: false; error: string };

export type DisconnectSmartleadKeyResult =
  | { ok: true }
  | { ok: false; error: string };

export async function saveSmartleadKeyAction(
  input: SaveSmartleadKeyInput,
): Promise<SaveSmartleadKeyResult> {
  try {
    const parsed = saveSmartleadKeySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid Smartlead API key.",
      };
    }

    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const encrypted = encryptSecret(parsed.data.apiKey);
    try {
      await listSmartleadCampaigns(parsed.data.apiKey);
    } catch {
      return {
        ok: false,
        error:
          "Could not verify Smartlead access. Check the API key and retry. Your saved connection is unchanged.",
      };
    }
    await setWorkspaceSmartleadKey(workspace.id, encrypted);

    revalidatePath("/settings/integrations");

    return {
      ok: true,
      maskedHint: maskSecret(parsed.data.apiKey.slice(-4)),
    };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    if (
      error instanceof Error &&
      error.message.includes("SMARTLEAD_ENCRYPTION_KEY")
    ) {
      return {
        ok: false,
        error: "Encryption configuration unavailable. Contact support.",
      };
    }
    return {
      ok: false,
      error: "Could not save Smartlead API key. Please try again.",
    };
  }
}

export async function testSmartleadKeyAction(): Promise<TestSmartleadKeyResult> {
  try {
    const { orgId } = await requireWorkspaceContext({
      redirectOnMissing: false,
      adminOnly: true,
    });
    const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

    const encrypted = await getWorkspaceSmartleadKeyEncrypted(workspace.id);
    if (!encrypted) {
      return { ok: false, error: "No Smartlead API key is connected yet." };
    }

    const apiKey = decryptSecret(encrypted);
    const campaigns = await listSmartleadCampaigns(apiKey);

    return { ok: true, campaignCount: campaigns.length };
  } catch (error) {
    if (error instanceof WorkspaceAuthError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: "Smartlead connection test failed.",
    };
  }
}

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
