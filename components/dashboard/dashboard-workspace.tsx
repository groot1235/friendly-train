"use client";
import { DashboardEmptyState } from "./dashboard-empty-state";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { DashboardOverview } from "@/db/queries/workspaces";
import {
  CampaignsTable,
  type DashboardTab,
  type StatusFilter,
  type WorkloadFilter,
} from "@/components/dashboard/campaigns-table";

import { DashboardCharts } from "./dashboard-charts";

export function DashboardWorkspace({
  overview,
  today,
}: {
  today: string;
  overview: DashboardOverview;
}) {
  const [tab, setTab] = React.useState<DashboardTab>("all");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [workloadFilter, setWorkloadFilter] =
    React.useState<WorkloadFilter>("all");

  const resetAll = React.useCallback(() => {
    setTab("all");
    setSearch("");
    setStatusFilter("all");
    setWorkloadFilter("all");
  }, []);

  const planBlocked =
    overview.planStatus === "paused" || overview.planStatus === "canceled";
  const quotaReached =
    overview.approvalLimit > 0 && overview.usage >= overview.approvalLimit;

  return (
    <div className="flex min-h-[calc(100dvh-100px)] flex-col gap-4">
      {/* Only show a compact notice strip when billing/quota blocks new research */}
      {(planBlocked || quotaReached) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/15 px-3 py-2 text-[12.5px] text-amber-900 dark:text-amber-300"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300"
              aria-hidden="true"
            />
            <span>
              {planBlocked
                ? overview.planStatus === "paused"
                  ? "Billing needs attention. Check Settings → Billing to resume research and new approvals."
                  : "Subscription ended. Existing drafts and CSV exports stay accessible."
                : `Approval limit reached (${overview.usage.toLocaleString()} of ${overview.approvalLimit.toLocaleString()} used). Existing reviews and CSV exports stay open.`}
            </span>
          </div>
          <Link
            href="/settings/billing"
            className="font-medium text-amber-900 dark:text-amber-300 underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-300"
          >
            Manage billing
          </Link>
        </div>
      )}

      {overview.campaigns.length === 0 ? (
        <DashboardEmptyState />
      ) : (
        <>
          <CampaignsTable
            campaigns={overview.campaigns}
            tab={tab}
            onTabChange={setTab}
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            workloadFilter={workloadFilter}
            onWorkloadFilterChange={setWorkloadFilter}
            onResetAll={resetAll}
          />

          <div className="mt-auto pt-1">
            <DashboardCharts overview={overview} today={today} />
          </div>
        </>
      )}
    </div>
  );
}
