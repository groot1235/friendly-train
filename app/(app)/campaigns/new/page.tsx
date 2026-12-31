import { workspaceRead } from "@/db/queries/workspaces";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { getWorkspaceExclusionSets } from "@/db/queries/exclusions";
import { getAlreadyContactedEmails } from "@/db/queries/campaigns";
import { NewCampaignWizard } from "@/components/campaigns/new-campaign-wizard";

async function NewCampaignContent() {
  const { orgId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

  const [exclusionSets, alreadyContacted] = await workspaceRead(
    Promise.all([
      getWorkspaceExclusionSets(workspace.id),
      getAlreadyContactedEmails(workspace.id),
    ]),
  );

  return (
    <NewCampaignWizard
      excludedEmails={Array.from(exclusionSets.emails)}
      excludedDomains={Array.from(exclusionSets.domains)}
      alreadyContactedEmails={Array.from(alreadyContacted)}
    />
  );
}

export default function NewCampaignPage() {
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          New campaign
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-4xl pt-2 sm:pt-5">
        <p className="text-[13px] text-neutral-600">
          Describe your offer, upload leads, then check which rows to keep.
        </p>
        <Suspense
          fallback={
            <div className="h-80 animate-pulse rounded-xl border border-border bg-card" />
          }
        >
          <NewCampaignContent />
        </Suspense>
      </div>
    </div>
  );
}
