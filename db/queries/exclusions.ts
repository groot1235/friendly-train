import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exclusions } from "@/db/schema";
import type { ParsedExclusionItem } from "@/lib/validators/exclusions";

export async function listExclusionsByWorkspace(workspaceId: string) {
  return db
    .select()
    .from(exclusions)
    .where(eq(exclusions.workspaceId, workspaceId))
    .orderBy(desc(exclusions.createdAt));
}

export async function addExclusionsBulk(
  workspaceId: string,
  items: ParsedExclusionItem[],
  reason?: string,
) {
  if (items.length === 0) {
    return { insertedCount: 0 };
  }

  const values = items.map((item) => ({
    workspaceId,
    type: item.type,
    value: item.value,
    reason: reason?.trim() ? reason.trim() : null,
  }));

  const inserted = await db
    .insert(exclusions)
    .values(values)
    .onConflictDoNothing({
      target: [exclusions.workspaceId, exclusions.type, exclusions.value],
    })
    .returning({ id: exclusions.id });

  return { insertedCount: inserted.length };
}

export async function deleteExclusion(
  workspaceId: string,
  exclusionId: string,
) {
  const [deleted] = await db
    .delete(exclusions)
    .where(
      and(
        eq(exclusions.workspaceId, workspaceId),
        eq(exclusions.id, exclusionId),
      ),
    )
    .returning({ id: exclusions.id });

  return deleted ?? null;
}

export async function getWorkspaceExclusionSets(workspaceId: string) {
  const rows = await db
    .select({ type: exclusions.type, value: exclusions.value })
    .from(exclusions)
    .where(eq(exclusions.workspaceId, workspaceId));

  const emails = new Set<string>();
  const domains = new Set<string>();

  for (const row of rows) {
    if (row.type === "email") {
      emails.add(row.value.toLowerCase());
    } else {
      domains.add(row.value.toLowerCase());
    }
  }

  return { emails, domains };
}
