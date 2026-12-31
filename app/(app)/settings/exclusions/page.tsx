import { workspaceRead } from "@/db/queries/workspaces";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { listExclusionsByWorkspace } from "@/db/queries/exclusions";
import { ExclusionsManager } from "@/components/exclusions/exclusions-manager";

async function ExclusionsContent() {
  const { orgId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
  const rows = await workspaceRead(listExclusionsByWorkspace(workspace.id));

  const initialExclusions = rows.map((row) => ({
    id: row.id,
    type: row.type,
    value: row.value,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  }));

  return <ExclusionsManager initialExclusions={initialExclusions} />;
}

export default function ExclusionsSettingsPage() {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Exclusions
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-6xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Skip these domains and email addresses when importing leads.
        </p>
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-56 animate-pulse rounded-xl border border-border bg-card" />
              <div className="h-48 animate-pulse rounded-xl border border-border bg-card" />
            </div>
          }
        >
          <ExclusionsContent />
        </Suspense>
      </div>
    </div>
  );
}
