"use client";

import * as React from "react";
import { CampaignMark } from "./campaign-mark";
import { DashboardEmptyState } from "./dashboard-empty-state";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Copy,
  Download,
  ExternalLink,
  FileText,
  ListFilter,
  MoreHorizontal,
  Radar,
  Search,
  Send,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { cn } from "cn";
import type { DashboardCampaignRow } from "@/db/queries/workspaces";
import {
  formatShortDate,
  getCampaignPrimaryAction,
  getCampaignProgressMeta,
  getCampaignStatusMeta,
} from "@/lib/dashboard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type DashboardTab =
  "all" | "needs_review" | "researching" | "drafts" | "pushed";

export type WorkloadFilter = "all" | "needs_review" | "failed" | "unpushed";

export type StatusFilter = "all" | DashboardCampaignRow["status"];

type SortKey =
  "name" | "status" | "leads" | "research" | "reviewed" | "created";
type SortDir = "asc" | "desc";

type OptionalColumn = "status" | "leads" | "research" | "reviewed";

const PAGE_SIZE = 6;
const COLUMNS_STORAGE_KEY = "unscrib:dashboard-columns";
const COLUMNS_EVENT = "unscrib:dashboard-columns-change";

const DEFAULT_COLUMNS: Record<OptionalColumn, boolean> = {
  status: true,
  leads: true,
  research: true,
  reviewed: true,
};

let cachedColumnsRaw: string | null = null;
let cachedColumnsObj: Record<OptionalColumn, boolean> = DEFAULT_COLUMNS;

function subscribeColumns(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(COLUMNS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(COLUMNS_EVENT, callback);
  };
}

function getColumnsSnapshot(): Record<OptionalColumn, boolean> {
  try {
    const raw = window.localStorage.getItem(COLUMNS_STORAGE_KEY);
    if (raw === cachedColumnsRaw) return cachedColumnsObj;
    cachedColumnsRaw = raw;
    if (!raw) {
      cachedColumnsObj = DEFAULT_COLUMNS;
      return cachedColumnsObj;
    }
    const parsed = JSON.parse(raw) as Partial<Record<OptionalColumn, boolean>>;
    cachedColumnsObj = {
      status: parsed.status ?? true,
      leads: parsed.leads ?? true,
      research: parsed.research ?? true,
      reviewed: parsed.reviewed ?? true,
    };
    return cachedColumnsObj;
  } catch {
    return DEFAULT_COLUMNS;
  }
}

function getServerColumnsSnapshot(): Record<OptionalColumn, boolean> {
  return DEFAULT_COLUMNS;
}

function setColumnVisible(col: OptionalColumn, visible: boolean) {
  const next = { ...getColumnsSnapshot(), [col]: visible };
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(COLUMNS_STORAGE_KEY, serialized);
    cachedColumnsRaw = serialized;
    cachedColumnsObj = next;
    window.dispatchEvent(new Event(COLUMNS_EVENT));
  } catch {
    // Ignore storage errors (private browsing).
  }
}

function resetColumns() {
  try {
    window.localStorage.removeItem(COLUMNS_STORAGE_KEY);
    cachedColumnsRaw = null;
    cachedColumnsObj = DEFAULT_COLUMNS;
    window.dispatchEvent(new Event(COLUMNS_EVENT));
  } catch {
    // Ignore storage errors.
  }
}

const OPTIONAL_COLUMN_OPTIONS: Array<{ key: OptionalColumn; label: string }> = [
  { key: "status", label: "Status" },
  { key: "leads", label: "Leads" },
  { key: "research", label: "Research" },
  { key: "reviewed", label: "Reviewed" },
];

const STATUS_ORDER: Record<DashboardCampaignRow["status"], number> = {
  researching: 1,
  ready: 2,
  cleaning: 3,
  draft: 4,
  pushed: 5,
};

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Any status" },
  { value: "draft", label: "Draft" },
  { value: "cleaning", label: "Cleaning" },
  { value: "researching", label: "Researching" },
  { value: "ready", label: "Ready" },
  { value: "pushed", label: "Pushed" },
];

const WORKLOAD_OPTIONS: Array<{ value: WorkloadFilter; label: string }> = [
  { value: "all", label: "Any workload" },
  { value: "needs_review", label: "Has drafts to review" },
  { value: "failed", label: "Has failed research" },
  { value: "unpushed", label: "Has unpushed approved" },
];

function getResearchRatio(c: DashboardCampaignRow): number {
  if (c.keptRows <= 0) return -1;
  return c.researchCompletedCount / c.keptRows;
}

function getReviewedRatio(c: DashboardCampaignRow): number {
  if (c.researchCompletedCount <= 0) return -1;
  return (c.approvedCount + c.rejectedCount) / c.researchCompletedCount;
}

function SortHeaderButton({
  icon: Icon,
  label,
  active,
  dir,
  align = "left",
  onClick,
}: {
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  active: boolean;
  dir: SortDir;
  align?: "left" | "right";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 text-[12px] font-medium text-neutral-600 transition-colors duration-150 hover:text-foreground",
        align === "right" && "ml-auto",
        active && "text-foreground",
      )}
    >
      {Icon && (
        <Icon
          strokeWidth={1.7}
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
      {active ? (
        dir === "asc" ? (
          <ArrowUp className="size-3 text-foreground" aria-hidden="true" />
        ) : (
          <ArrowDown className="size-3 text-foreground" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="size-2.5 opacity-40" aria-hidden="true" />
      )}
    </button>
  );
}

function CampaignRowMenu({
  campaign,
  onCopyResult,
}: {
  campaign: DashboardCampaignRow;
  onCopyResult: (result: { type: "success" | "error"; text: string }) => void;
}) {
  const canReview = campaign.researchCompletedCount > 0;

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/campaigns/${campaign.id}`;
    try {
      await navigator.clipboard.writeText(url);
      onCopyResult({
        type: "success",
        text: `Copied link for “${campaign.name}”.`,
      });
    } catch {
      onCopyResult({
        type: "error",
        text: "Could not copy link. Copy it from the campaign URL bar.",
      });
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More actions for ${campaign.name}`}
        className="inline-flex size-7 items-center justify-center rounded-[6px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
      >
        <MoreHorizontal className="size-4" strokeWidth={1.7} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-48 rounded-[8px] border border-border bg-background p-1 shadow-md"
      >
        <DropdownMenuItem render={<Link href={`/campaigns/${campaign.id}`} />}>
          <ExternalLink className="size-3.5 text-muted-foreground" />
          Open campaign
        </DropdownMenuItem>
        {canReview && (
          <DropdownMenuItem
            render={<Link href={`/campaigns/${campaign.id}/review`} />}
          >
            <Check className="size-3.5 text-muted-foreground" />
            Review drafts
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          render={<Link href={`/campaigns/${campaign.id}/export`} />}
        >
          <Send className="size-3.5 text-muted-foreground" />
          Export / Push
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1 bg-neutral-100" />
        <DropdownMenuItem
          render={<a href={`/api/campaigns/${campaign.id}/export`} />}
        >
          <Download className="size-3.5 text-muted-foreground" />
          Download CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void handleCopyLink()}>
          <Copy className="size-3.5 text-muted-foreground" />
          Copy campaign link
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CampaignPreviewTrigger({
  campaign,
}: {
  campaign: DashboardCampaignRow;
}) {
  const status = getCampaignStatusMeta(campaign);
  const action = getCampaignPrimaryAction(campaign);
  const progress = getCampaignProgressMeta(campaign);

  return (
    <HoverCard>
      <HoverCardTrigger
        delay={380}
        closeDelay={120}
        render={
          <Link
            href={`/campaigns/${campaign.id}`}
            className="block truncate text-[13px] font-medium text-foreground transition-colors duration-150 hover:text-workspace-link focus-visible:rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
          />
        }
      >
        {campaign.name}
      </HoverCardTrigger>
      <HoverCardContent
        side="right"
        align="start"
        sideOffset={10}
        className="w-[280px] rounded-[8px] border border-border bg-background p-3.5 shadow-md ring-0"
      >
        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-[13px] font-semibold leading-snug text-foreground break-words">
              {campaign.name}
            </p>
            <div className="flex items-center gap-1.5 text-[12px]">
              <span
                className={cn("size-1.5 rounded-full", status.dotClass)}
                aria-hidden="true"
              />
              <span className={status.textClass}>{status.label}</span>
              <span className="text-muted-foreground">
                · {formatShortDate(campaign.createdAt)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-2.5 text-[12px]">
            <div>
              <p className="text-muted-foreground">Lead cleanup</p>
              <p className="mt-0.5 font-medium text-foreground tabular-nums">
                {campaign.keptRows} kept
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {campaign.totalRows} total · {campaign.droppedRows} dropped
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Research</p>
              <p className="mt-0.5 font-medium text-foreground tabular-nums">
                {campaign.researchCompletedCount} done
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {campaign.pendingResearchCount + campaign.researchingCount}{" "}
                pending
                {campaign.failedResearchCount > 0
                  ? ` · ${campaign.failedResearchCount} failed`
                  : ""}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Review</p>
              <p className="mt-0.5 font-medium text-foreground tabular-nums">
                {campaign.approvedCount} approved
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {campaign.rejectedCount} rejected · {campaign.needsReviewCount}{" "}
                left
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Export</p>
              <p className="mt-0.5 font-medium text-foreground tabular-nums">
                {campaign.pushedCount} pushed
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {campaign.unpushedApprovedCount} unpushed
              </p>
            </div>
          </div>

          {progress.kind === "research" && (
            <div className="space-y-1 border-t border-border pt-2">
              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>Research progress</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-accent">
                <div
                  className="h-full rounded-full bg-[#2D52E6]"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          <div className="border-t border-border pt-2.5">
            <Link
              href={action.href}
              className="inline-flex w-full items-center justify-center gap-1 rounded-[6px] border border-border bg-neutral-50 px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>{action.mobileLabel}</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function ResearchCell({ campaign }: { campaign: DashboardCampaignRow }) {
  if (campaign.keptRows <= 0) {
    return <span className="text-[13px] text-muted-foreground">—</span>;
  }

  if (campaign.status === "draft" || campaign.status === "cleaning") {
    return <span className="text-[13px] text-muted-foreground">—</span>;
  }

  const done = campaign.researchCompletedCount;
  const total = campaign.keptRows;
  const pct = Math.min(100, Math.round((done / total) * 100));

  if (campaign.status === "researching") {
    return (
      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label={`Research progress for ${campaign.name}`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 w-[72px] shrink-0 overflow-hidden rounded-full bg-neutral-100"
        >
          <div
            className="h-full rounded-full bg-[#2D52E6] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-[12px] text-neutral-600 tabular-nums">{pct}%</span>
      </div>
    );
  }

  if (done === 0 && campaign.failedResearchCount > 0) {
    return (
      <span className="text-[12px] text-red-700 dark:text-red-300 tabular-nums">
        {campaign.failedResearchCount} failed
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5 text-[13px] tabular-nums">
      <Check
        className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300"
        strokeWidth={2}
        aria-hidden="true"
      />
      <span className="text-foreground">{done.toLocaleString()}</span>
      {campaign.failedResearchCount > 0 && (
        <span className="text-[11px] text-red-600 dark:text-red-300">
          ({campaign.failedResearchCount} failed)
        </span>
      )}
    </div>
  );
}

function ReviewedCell({ campaign }: { campaign: DashboardCampaignRow }) {
  const total = campaign.researchCompletedCount;
  const reviewed = campaign.approvedCount + campaign.rejectedCount;

  if (total <= 0) {
    return <span className="text-[13px] text-muted-foreground">—</span>;
  }

  return (
    <Tooltip>
      <TooltipTrigger
        className="inline-flex items-baseline gap-0.5 text-[13px] tabular-nums focus-visible:rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
        aria-label={`${reviewed} of ${total} drafts reviewed for ${campaign.name}`}
      >
        <span className="font-medium text-foreground">
          {reviewed.toLocaleString()}
        </span>
        <span className="text-neutral-400">/</span>
        <span className="text-muted-foreground">{total.toLocaleString()}</span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="bg-primary text-[11.5px] leading-relaxed text-primary-foreground"
      >
        <p className="tabular-nums">Approved: {campaign.approvedCount}</p>
        <p className="tabular-nums">Rejected: {campaign.rejectedCount}</p>
        <p className="tabular-nums">Pending: {campaign.needsReviewCount}</p>
        {campaign.noSourceCount > 0 && (
          <p className="tabular-nums text-neutral-300">
            No source: {campaign.noSourceCount}
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export function CampaignsTable({
  campaigns,
  tab,
  onTabChange,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  workloadFilter,
  onWorkloadFilterChange,
  onResetAll,
}: {
  campaigns: DashboardCampaignRow[];
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  search: string;
  onSearchChange: (q: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (s: StatusFilter) => void;
  workloadFilter: WorkloadFilter;
  onWorkloadFilterChange: (w: WorkloadFilter) => void;
  onResetAll: () => void;
}) {
  const [sortKey, setSortKey] = React.useState<SortKey>("created");
  const [sortDir, setSortDir] = React.useState<SortDir>("desc");
  const [page, setPage] = React.useState(1);
  const [toast, setToast] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const visibleCols = React.useSyncExternalStore(
    subscribeColumns,
    getColumnsSnapshot,
    getServerColumnsSnapshot,
  );

  React.useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const tabCounts = React.useMemo(
    () => ({
      all: campaigns.length,
      needs_review: campaigns.filter((c) => c.needsReviewCount > 0).length,
      researching: campaigns.filter((c) => c.status === "researching").length,
      drafts: campaigns.filter(
        (c) => c.status === "draft" || c.status === "cleaning",
      ).length,
      pushed: campaigns.filter((c) => c.status === "pushed").length,
    }),
    [campaigns],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();

    return campaigns
      .filter((c) => {
        if (tab === "needs_review" && c.needsReviewCount <= 0) return false;
        if (tab === "researching" && c.status !== "researching") return false;
        if (
          tab === "drafts" &&
          c.status !== "draft" &&
          c.status !== "cleaning"
        ) {
          return false;
        }
        if (tab === "pushed" && c.status !== "pushed") return false;

        if (statusFilter !== "all" && c.status !== statusFilter) return false;

        if (workloadFilter === "needs_review" && c.needsReviewCount <= 0) {
          return false;
        }
        if (workloadFilter === "failed" && c.failedResearchCount <= 0) {
          return false;
        }
        if (workloadFilter === "unpushed" && c.unpushedApprovedCount <= 0) {
          return false;
        }

        if (q && !c.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        switch (sortKey) {
          case "name":
            cmp = a.name.localeCompare(b.name);
            break;
          case "status":
            cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
            break;
          case "leads":
            cmp = a.keptRows - b.keptRows;
            break;
          case "research":
            cmp = getResearchRatio(a) - getResearchRatio(b);
            break;
          case "reviewed":
            cmp = getReviewedRatio(a) - getReviewedRatio(b);
            break;
          case "created":
            cmp =
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            break;
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [campaigns, tab, search, statusFilter, workloadFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const toggleSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" || key === "status" ? "asc" : "desc");
    }
  };

  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (workloadFilter !== "all" ? 1 : 0);

  const tabs: Array<{ key: DashboardTab; label: string; count: number }> = [
    { key: "all", label: "All campaigns", count: tabCounts.all },
    {
      key: "needs_review",
      label: "Needs review",
      count: tabCounts.needs_review,
    },
    { key: "researching", label: "Researching", count: tabCounts.researching },
    { key: "drafts", label: "Drafts", count: tabCounts.drafts },
    { key: "pushed", label: "Pushed", count: tabCounts.pushed },
  ];

  const hiddenColsCount = OPTIONAL_COLUMN_OPTIONS.filter(
    (o) => !visibleCols[o.key],
  ).length;

  return (
    <TooltipProvider delay={350}>
      <div className="space-y-3">
        {/* View tabs row (Reference 2 aesthetic) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Campaign views"
            className="flex max-w-full flex-wrap items-center gap-0.5 rounded-[7px] border border-border bg-neutral-50 p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onTabChange(item.key);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-[12.5px] font-medium transition-colors duration-150",
                    active
                      ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-border/80"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  {item.count > 0 && (
                    <span
                      className={cn(
                        "text-[11px] font-normal tabular-nums",
                        active ? "text-neutral-600" : "text-muted-foreground",
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex min-w-[min(100%,350px)] flex-wrap flex-1 items-center justify-end gap-2">
            <div className="flex items-center gap-2">
              {/* Filter Popover */}
              <Popover>
                <PopoverTrigger
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-8 gap-1.5 rounded-[6px] border-border bg-background px-2.5 text-[12.5px] font-medium text-foreground shadow-none transition-colors hover:bg-muted",
                    activeFilterCount > 0 && "border-[#2D52E6]/40 bg-blue-50 dark:bg-blue-500/15",
                  )}
                >
                  <ListFilter
                    className="size-3.5 text-neutral-600"
                    strokeWidth={1.7}
                  />
                  <span>Filter</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-[#2D52E6] px-1 text-[10.5px] font-medium text-white tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-60 max-h-[min(80dvh,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[8px] border border-border bg-background p-3 shadow-md ring-0"
                >
                  <PopoverHeader className="mb-2.5 flex-row items-center justify-between">
                    <PopoverTitle className="text-[12px] font-semibold text-foreground">
                      Filter campaigns
                    </PopoverTitle>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onStatusFilterChange("all");
                          onWorkloadFilterChange("all");
                          setPage(1);
                        }}
                        className="text-[11.5px] font-medium text-workspace-link hover:underline"
                      >
                        Clear filters
                      </button>
                    )}
                  </PopoverHeader>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="filter-status"
                        className="text-[11.5px] font-medium text-neutral-600"
                      >
                        Status
                      </label>
                      <select
                        id="filter-status"
                        value={statusFilter}
                        onChange={(e) => {
                          onStatusFilterChange(e.target.value as StatusFilter);
                          setPage(1);
                        }}
                        className="h-8 w-full rounded-[6px] border border-border bg-background px-2 text-[12.5px] text-foreground focus:border-[#2D52E6] focus:outline-none"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="filter-workload"
                        className="text-[11.5px] font-medium text-neutral-600"
                      >
                        Workload
                      </label>
                      <select
                        id="filter-workload"
                        value={workloadFilter}
                        onChange={(e) => {
                          onWorkloadFilterChange(
                            e.target.value as WorkloadFilter,
                          );
                          setPage(1);
                        }}
                        className="h-8 w-full rounded-[6px] border border-border bg-background px-2 text-[12.5px] text-foreground focus:border-[#2D52E6] focus:outline-none"
                      >
                        {WORKLOAD_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>

              {/* Display Popover (column visibility persisted in localStorage) */}
              <Popover>
                <PopoverTrigger
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "hidden h-8 gap-1.5 rounded-[6px] border-border bg-background px-2.5 text-[12.5px] font-medium text-foreground shadow-none transition-colors hover:bg-muted md:inline-flex",
                  )}
                >
                  <SlidersHorizontal
                    className="size-3.5 text-neutral-600"
                    strokeWidth={1.7}
                  />
                  <span>Display</span>
                  {hiddenColsCount > 0 && (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      ({4 - hiddenColsCount}/4)
                    </span>
                  )}
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-52 max-h-[min(80dvh,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[8px] border border-border bg-background p-3 shadow-md ring-0"
                >
                  <PopoverHeader className="mb-2 flex-row items-center justify-between">
                    <PopoverTitle className="text-[12px] font-semibold text-foreground">
                      Visible columns
                    </PopoverTitle>
                    {hiddenColsCount > 0 && (
                      <button
                        type="button"
                        onClick={resetColumns}
                        className="text-[11.5px] font-medium text-workspace-link hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </PopoverHeader>
                  <div className="space-y-2">
                    {OPTIONAL_COLUMN_OPTIONS.map((col) => (
                      <label
                        key={col.key}
                        className="flex cursor-pointer items-center gap-2 rounded-[4px] py-0.5 text-[12.5px] text-foreground select-none hover:bg-muted"
                      >
                        <Checkbox
                          checked={visibleCols[col.key]}
                          onCheckedChange={(checked) =>
                            setColumnVisible(col.key, Boolean(checked))
                          }
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                    <p className="border-t border-border pt-2 text-[11px] text-muted-foreground">
                      Campaign and Next action are always visible.
                    </p>
                  </div>
                </PopoverContent>
              </Popover>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onStatusFilterChange("all");
                    onWorkloadFilterChange("all");
                    setPage(1);
                  }}
                  className="text-[12px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="relative min-w-[120px] flex-1 sm:max-w-[220px]">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.7}
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(1);
                }}
                placeholder="Search campaigns..."
                aria-label="Search campaigns"
                className="h-8 rounded-[6px] border-border bg-background pl-8 pr-7 text-[12.5px] shadow-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-0"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Inline copy feedback */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "flex items-center justify-between rounded-[6px] border px-3 py-1.5 text-[12px]",
              toast.type === "success"
                ? "border-border bg-neutral-50 text-foreground"
                : "border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 text-red-800 dark:text-red-300",
            )}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Table / Empty / Mobile stacked cards */}
        {pageItems.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center overflow-hidden rounded-xl border border-border bg-background px-6 text-center">
            {campaigns.length === 0 ? (
              <DashboardEmptyState embedded />
            ) : (
              <>
                <p className="text-[14px] font-medium text-foreground">
                  {tab === "needs_review" && !search && activeFilterCount === 0
                    ? "All caught up"
                    : "No campaigns match these filters"}
                </p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  {tab === "needs_review" && !search && activeFilterCount === 0
                    ? "There are no drafts waiting for review right now."
                    : "Try clearing your search or adjusting the active view."}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onResetAll();
                    setPage(1);
                  }}
                  className="mt-4 h-8 rounded-[6px] border-border text-[12.5px] shadow-none"
                >
                  Reset filters
                </Button>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Desktop campaigns table (fixed 320px height fits entire page in one 1600x765 frame) */}
            <div className="hidden h-[320px] flex-col overflow-hidden rounded-xl border border-border bg-background md:flex">
              <div className="flex-1 overflow-auto">
                <table className="w-full min-w-[690px] table-fixed border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-neutral-50">
                    <tr
                      className="h-[34px] bg-neutral-50"
                      style={{
                        backgroundImage:
                          "linear-gradient(to right, transparent 16px, color-mix(in srgb, var(--border) 75%, transparent) 16px, color-mix(in srgb, var(--border) 75%, transparent) calc(100% - 16px), transparent calc(100% - 16px))",
                        backgroundSize: "100% 1px",
                        backgroundPosition: "bottom",
                        backgroundRepeat: "no-repeat",
                      }}
                    >
                      <th
                        scope="col"
                        aria-sort={
                          sortKey === "name"
                            ? sortDir === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        className="w-auto px-4 py-1.5"
                      >
                        <SortHeaderButton
                          icon={FileText}
                          label="Campaign"
                          active={sortKey === "name"}
                          dir={sortDir}
                          onClick={() => toggleSort("name")}
                        />
                      </th>

                      {visibleCols.status && (
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "status"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                          className="w-[140px] px-3 py-1.5"
                        >
                          <SortHeaderButton
                            icon={CircleDot}
                            label="Status"
                            active={sortKey === "status"}
                            dir={sortDir}
                            onClick={() => toggleSort("status")}
                          />
                        </th>
                      )}

                      {visibleCols.leads && (
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "leads"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                          className="w-[84px] px-3 py-1.5 text-right"
                        >
                          <SortHeaderButton
                            icon={Users}
                            label="Leads"
                            active={sortKey === "leads"}
                            dir={sortDir}
                            align="right"
                            onClick={() => toggleSort("leads")}
                          />
                        </th>
                      )}

                      {visibleCols.research && (
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "research"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                          className="hidden w-[144px] px-3 py-1.5 xl:table-cell"
                        >
                          <SortHeaderButton
                            icon={Radar}
                            label="Research"
                            active={sortKey === "research"}
                            dir={sortDir}
                            onClick={() => toggleSort("research")}
                          />
                        </th>
                      )}

                      {visibleCols.reviewed && (
                        <th
                          scope="col"
                          aria-sort={
                            sortKey === "reviewed"
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                          className="hidden w-[108px] px-3 py-1.5 lg:table-cell"
                        >
                          <SortHeaderButton
                            icon={CheckSquare}
                            label="Reviewed"
                            active={sortKey === "reviewed"}
                            dir={sortDir}
                            onClick={() => toggleSort("reviewed")}
                          />
                        </th>
                      )}

                      <th
                        scope="col"
                        className="w-[146px] px-3 py-1.5 text-right text-[12px] font-medium text-neutral-600"
                      >
                        Next action
                      </th>
                      <th scope="col" className="w-[44px] px-3 py-1.5">
                        <span className="sr-only">More actions</span>
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {pageItems.map((campaign, idx) => {
                      const status = getCampaignStatusMeta(campaign);
                      const action = getCampaignPrimaryAction(campaign);
                      const isReviewAction = action.intent === "review";
                      const showDivider =
                        idx < pageItems.length - 1 || pageItems.length < PAGE_SIZE;

                      return (
                        <tr
                          key={campaign.id}
                          className="h-[46px] bg-background transition-colors duration-150 hover:bg-muted"
                          style={
                            showDivider
                              ? {
                                  backgroundImage:
                                    "linear-gradient(to right, transparent 16px, color-mix(in srgb, var(--border) 60%, transparent) 16px, color-mix(in srgb, var(--border) 60%, transparent) calc(100% - 16px), transparent calc(100% - 16px))",
                                  backgroundSize: "100% 1px",
                                  backgroundPosition: "bottom",
                                  backgroundRepeat: "no-repeat",
                                }
                              : undefined
                          }
                        >
                          <td className="max-w-[340px] px-4 py-1.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <CampaignMark name={campaign.name} />
                              <div className="min-w-0 flex-1">
                                <CampaignPreviewTrigger campaign={campaign} />
                                <p className="truncate text-[11.5px] leading-tight text-muted-foreground">
                                  {campaign.totalRows.toLocaleString()} imported
                                  · {formatShortDate(campaign.createdAt)}
                                </p>
                              </div>
                            </div>
                          </td>

                          {visibleCols.status && (
                            <td className="px-3 py-1.5 whitespace-nowrap">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium",
                                  status.badgeClass,
                                )}
                              >
                                <span
                                  className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    status.dotClass,
                                  )}
                                  aria-hidden="true"
                                />
                                <span>{status.label}</span>
                              </span>
                            </td>
                          )}

                          {visibleCols.leads && (
                            <td className="px-3 py-1.5 text-right whitespace-nowrap">
                              <Tooltip>
                                <TooltipTrigger
                                  className="text-[13px] font-medium text-foreground tabular-nums focus-visible:rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35"
                                  aria-label={`${campaign.keptRows} kept leads (${campaign.totalRows} imported, ${campaign.droppedRows} dropped)`}
                                >
                                  {campaign.keptRows.toLocaleString()}
                                </TooltipTrigger>
                                <TooltipContent
                                  side="top"
                                  className="bg-primary text-[11.5px] leading-relaxed text-primary-foreground"
                                >
                                  <p className="tabular-nums">
                                    Imported:{" "}
                                    {campaign.totalRows.toLocaleString()}
                                  </p>
                                  <p className="tabular-nums">
                                    Kept: {campaign.keptRows.toLocaleString()}
                                  </p>
                                  <p className="tabular-nums text-neutral-300">
                                    Dropped:{" "}
                                    {campaign.droppedRows.toLocaleString()}
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </td>
                          )}

                          {visibleCols.research && (
                            <td className="hidden px-3 py-1.5 whitespace-nowrap xl:table-cell">
                              <ResearchCell campaign={campaign} />
                            </td>
                          )}

                          {visibleCols.reviewed && (
                            <td className="hidden px-3 py-1.5 whitespace-nowrap lg:table-cell">
                              <ReviewedCell campaign={campaign} />
                            </td>
                          )}

                          <td className="px-3 py-1.5 text-right whitespace-nowrap">
                            <Link
                              href={action.href}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-background px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D52E6]/35",
                                isReviewAction
                                  ? "text-workspace-link hover:bg-blue-50 dark:hover:bg-blue-500/15"
                                  : "text-neutral-600 hover:bg-accent hover:text-foreground",
                              )}
                            >
                              <span>{action.label}</span>
                              <ArrowRight
                                className="size-3"
                                strokeWidth={1.8}
                              />
                            </Link>
                          </td>

                          <td className="px-3 py-1.5 text-right">
                            <CampaignRowMenu
                              campaign={campaign}
                              onCopyResult={setToast}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile stacked cards */}
            <div className="divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-background md:hidden">
              {pageItems.map((campaign) => {
                const status = getCampaignStatusMeta(campaign);
                const action = getCampaignPrimaryAction(campaign);
                const isReviewAction = action.intent === "review";

                return (
                  <div key={campaign.id} className="space-y-3 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <CampaignMark name={campaign.name} />
                        <div className="min-w-0">
                          <Link
                            href={`/campaigns/${campaign.id}`}
                            className="block truncate text-[13.5px] font-medium text-foreground"
                          >
                            {campaign.name}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1",
                                status.textClass,
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  status.dotClass,
                                )}
                                aria-hidden="true"
                              />
                              {status.label}
                            </span>
                            <span className="text-neutral-400">·</span>
                            <span className="text-muted-foreground">
                              {formatShortDate(campaign.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <CampaignRowMenu
                        campaign={campaign}
                        onCopyResult={setToast}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 text-[12px] text-neutral-600 tabular-nums">
                      <span>{campaign.keptRows.toLocaleString()} kept</span>
                      <div className="flex items-center gap-2">
                        {campaign.researchCompletedCount > 0 ? (
                          <span>
                            {campaign.approvedCount + campaign.rejectedCount} /{" "}
                            {campaign.researchCompletedCount} reviewed
                          </span>
                        ) : (
                          <ResearchCell campaign={campaign} />
                        )}
                      </div>
                    </div>

                    <Link
                      href={action.href}
                      className={cn(
                        "inline-flex h-8 w-full items-center justify-center gap-1 rounded-[6px] border px-3 text-[12.5px] font-medium transition-colors",
                        isReviewAction
                          ? "border-[#2D52E6]/25 bg-blue-50 dark:bg-blue-500/15 text-workspace-link"
                          : "border-border bg-neutral-50 text-foreground",
                      )}
                    >
                      <span>{action.mobileLabel}</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>

            {/* Pagination (hidden when <= page size rows) */}
            {filtered.length > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-3 pt-1 text-[12px] text-muted-foreground">
                <span className="tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} of{" "}
                  {filtered.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 rounded-[6px] border-border px-2 text-[12px] shadow-none"
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-7 rounded-[6px] border-border px-2 text-[12px] shadow-none"
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
