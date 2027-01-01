import { workspaceRead } from "@/db/queries/workspaces";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { requireWorkspaceContext } from "@/lib/auth";
import { getOrCreateWorkspaceByClerkOrgId } from "@/db/queries/workspaces";
import { getCampaignById } from "@/db/queries/campaigns";

import { campaignIdSchema } from "@/lib/validators/campaigns";
import { Destinations } from "@/components/export/export-panel";

async function CampaignExportContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = campaignIdSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const { orgId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

  const campaign = await workspaceRead(
    getCampaignById(workspace.id, parsedId.data),
  );
  if (!campaign) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <Link
          href={`/campaigns/${campaign.id}`}
          className="max-w-[45%] truncate text-[13px] text-neutral-500 hover:text-foreground"
        >
          {campaign.name}
        </Link>
        <ChevronRight className="size-3.5 shrink-0 text-neutral-400" />
        <h1 className="text-base font-semibold tracking-tight text-neutral-900">
          Export &amp; drafts
        </h1>
      </header>
      <div className="mx-auto max-w-5xl space-y-4 pt-2 sm:pt-5">
        <Destinations
          campaignId={campaign.id}
          advanced={
            workspace.tier === "pro" && workspace.planStatus === "active"
          }
        />
      </div>
    </div>
  );
}

export default function CampaignExportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-md bg-muted" />
          <div className="grid gap-6 md:grid-cols-2">
            <div className="h-64 animate-pulse rounded-xl bg-card" />
            <div className="h-64 animate-pulse rounded-xl bg-card" />
          </div>
        </div>
      }
    >
      <CampaignExportContent params={params} />
    </Suspense>
  );
}
