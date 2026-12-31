import { workspaceRead } from "@/db/queries/workspaces";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceSmartleadKeyStatus,
} from "@/db/queries/workspaces";
import { SmartleadSettings } from "@/components/integrations/smartlead-settings";

async function IntegrationsContent() {
  const { orgId, admin } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
  const { connected } = await workspaceRead(
    getWorkspaceSmartleadKeyStatus(workspace.id),
  );

  if (!admin)
    return (
      <p className="text-xs">
        {connected ? "Smartlead key saved." : "Smartlead disconnected."} Ask a
        workspace administrator to change this integration.
      </p>
    );
  return <SmartleadSettings initialConnected={connected} />;
}

export default function IntegrationsSettingsPage() {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Integrations
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-3xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Connect Smartlead to push approved leads to your campaigns.
        </p>
        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <IntegrationsContent />
        </Suspense>
      </div>
    </div>
  );
}
