import {getOrCreateWorkspaceByClerkOrgId} from "@/db/queries/workspaces";
import { requireWorkspaceContext } from "@/lib/auth";
import { Suspense } from "react";
import { TeamProfile } from "@/components/app/team-profile";

export default function TeamSettingsPage() {
  return (
    <Suspense>
      <Team />
    </Suspense>
  );
}
async function Team() {
  const { admin,orgId } = await requireWorkspaceContext();const workspace=await getOrCreateWorkspaceByClerkOrgId(orgId);
  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Team
        </h1>
      </header>
      <div className="mx-auto space-y-4 max-w-5xl pt-2 sm:pt-5">
        <TeamProfile seats={workspace.tier==="starter"?1:3} admin={admin} />
      </div>
    </div>
  );
}
