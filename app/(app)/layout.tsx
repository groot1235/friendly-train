import { cookies } from "next/headers";
import { Suspense } from "react";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getOrCreateWorkspaceByClerkOrgId,
  getWorkspaceQuotaSnapshot,
} from "@/db/queries/workspaces";
import { AppShell, type SidebarQuota } from "@/components/app/sidebar";

async function ShellWithQuota({ children }: { children: React.ReactNode }) {
  const { orgId } = await requireWorkspaceContext();
  const initialDark = (await cookies()).get("unscrib-theme")?.value !== "light";
  let quota: SidebarQuota | null = null;

  if (process.env.DATABASE_URL?.trim()) {
    try {
      const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);
      const snapshot = await getWorkspaceQuotaSnapshot(workspace.id);
      quota = {
        label: snapshot.label,
        planStatus: snapshot.planStatus,
        approvedCount: snapshot.approvedCount,
        approvalLimit: snapshot.monthlyQuota,
        needsReviewCount: snapshot.needsReviewCount,
      };
    } catch {
      // Keep the shell navigable if the DB is temporarily unreachable.
      quota = null;
    }
  }

  return (
    <AppShell
      expectedOrg={orgId}
      key={orgId}
      quota={quota}
      initialDark={initialDark}
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="shell-fallback min-h-screen bg-background lg:pl-[248px]">
          <div className="h-[50px] border-b border-border bg-background px-6" />
          <div className="px-6 py-5">
            <div className="h-8 w-44 animate-pulse rounded-[6px] bg-muted" />
          </div>
        </div>
      }
    >
      <ShellWithQuota>{children}</ShellWithQuota>
    </Suspense>
  );
}
