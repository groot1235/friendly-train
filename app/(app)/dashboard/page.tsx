import { workspaceRead } from "@/db/queries/workspaces";
import Link from "next/link";
import { Suspense } from "react";
import { Database, Plus } from "lucide-react";
import { cn } from "cn";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceDashboardOverview,
} from "@/db/queries/workspaces";
import { buttonVariants } from "@/components/ui/button";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";

function MissingDatabaseState() {
  return (
    <div className="rounded-[8px] border border-border bg-neutral-50 p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-border bg-background text-muted-foreground">
          <Database className="size-4" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-[14px] font-semibold text-foreground">
            Connect your development database
          </h2>
          <p className="max-w-xl text-[13px] leading-relaxed text-neutral-600">
            Add the pooled Neon connection string as{" "}
            <code className="rounded bg-accent px-1 py-0.5 font-mono text-[12px] text-foreground">
              DATABASE_URL
            </code>{" "}
            in{" "}
            <code className="rounded bg-accent px-1 py-0.5 font-mono text-[12px] text-foreground">
              .env.local
            </code>
            , then reload this page.
          </p>
        </div>
      </div>
    </div>
  );
}

function DashboardHeader({
  count,
  showAction = true,
}: {
  count?: number;
  showAction?: boolean;
}) {
  return (
    <header className="flex h-[50px] items-center justify-between gap-4 border-b border-border bg-background px-4 sm:px-5">
      <div className="flex items-baseline gap-2">
        <h1 className="text-[16px] leading-none font-semibold tracking-[-0.02em] text-foreground">
          Campaigns
        </h1>
        {typeof count === "number" && count > 0 && (
          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-normal text-muted-foreground tabular-nums">
            {count.toLocaleString()}
          </span>
        )}
      </div>

      {showAction && (
        <Link
          href="/campaigns/new"
          className={cn(
            buttonVariants({ size: "sm" }),
            "h-8 gap-1.5 rounded-[6px] bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-none transition-colors duration-150 hover:bg-primary/90",
          )}
        >
          <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
          <span>New campaign</span>
        </Link>
      )}
    </header>
  );
}

async function DashboardData() {
  const { orgId } = await requireWorkspaceContext();

  if (
    process.env.NODE_ENV === "development" &&
    !process.env.DATABASE_URL?.trim()
  ) {
    return (
      <>
        <DashboardHeader />
        <div className="px-4 py-4 sm:px-5">
          <MissingDatabaseState />
        </div>
      </>
    );
  }

  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
  const overview = await workspaceRead(
    getWorkspaceDashboardOverview(workspace.id),
  );

  return (
    <>
      <DashboardHeader
        count={overview.totalCampaigns}
        showAction={overview.totalCampaigns > 0}
      />
      <div className="px-4 py-4 sm:px-5">
        <DashboardWorkspace
          overview={overview}
          today={new Date().toISOString().slice(0, 10)}
        />
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardData />
    </Suspense>
  );
}
