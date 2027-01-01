"use server";
import { tasks } from "@trigger.dev/sdk";
import { revalidatePath } from "next/cache";
import { requireWorkspaceContext } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { boxes, preview, reserveWrite, binding } from "@/db/queries/mailbox";
import { config, unpack } from "@/lib/mailbox";
import {
  previewSchema,
  saveSchema,
  providerSchema,
  messageSchema,
} from "@/lib/validators/mailbox";
import type { saveMailboxDraft } from "@/src/trigger/mailbox";

async function context() {
  const { orgId, userId, admin } = await requireWorkspaceContext({
    redirectOnMissing: false,
  });
  const { id } = await getOrCreateWorkspaceByClerkOrgId(orgId);
  return { id, userId, admin };
}
export async function approvedPreview(input: unknown) {
  try {
    const { campaignId, mailbox, touch } = previewSchema.parse(input);
    const { id, userId, admin } = await context();
    const options = (
      admin && process.env.TRIGGER_SECRET_KEY ? await boxes(id, userId) : []
    )
      .flatMap((b) => {
        try {
          const provider = providerSchema.parse(b.provider);
          return config(provider)
            ? [
                {
                  id: b.id,
                  provider,
                  email: unpack(b.credentials, binding(b) + b.identity).email,
                },
              ]
            : [];
        } catch {
          return [];
        }
      })
      .sort((a, b) => a.provider.localeCompare(b.provider));
    const selected = mailbox ?? options[0]?.id ?? null;
    return {
      ok: true as const,
      options,
      rows: await preview(id, campaignId, touch, userId, selected),
    };
  } catch {
    return {
      ok: false as const,
      error: "Cannot load approved copy. Refresh and try again.",
    };
  }
}
export async function queueDrafts(input: unknown) {
  try {
    const { campaignId, items, subject, mailbox, touch } =
      saveSchema.parse(input);
    const { id, userId, admin } = await context();
    if (!admin || !process.env.TRIGGER_SECRET_KEY) throw Error();
    const box = (await boxes(id, userId)).find((b) => b.id === mailbox);
    if (!box || !config(providerSchema.parse(box.provider))) throw Error();
    const rows = await preview(id, campaignId, touch, userId, mailbox);
    const results: Record<string, string> = {};
    for (const item of items) {
      const row = rows.find(
        (r) => r.id === item.id && r.version === item.version,
      );
      if (
        !row ||
        !messageSchema.safeParse({ to: row.email, body: row.body, subject })
          .success
      ) {
        results[item.id] = "Review changed copy or exclusions.";
        continue;
      }
      const operation = await reserveWrite(
        box,
        item.id,
        touch,
        item.version,
        subject,
      );
      if (!operation) {
        results[item.id] =
          "Already reserved or unavailable. Check Drafts before continuing.";
        continue;
      }
      try {
        await tasks.trigger<typeof saveMailboxDraft>("save-mailbox-draft", {
          workspaceId: id,
          operation,
        });
        results[item.id] = "Queued";
      } catch {
        results[item.id] =
          "Dispatch uncertain. Check progress before retrying.";
      }
    }
    revalidatePath("/campaigns/" + campaignId + "/export");
    return { ok: true as const, results };
  } catch {
    return {
      ok: false as const,
      error:
        "Check your mailbox connection, access and subject. Refresh progress before retrying.",
    };
  }
}
