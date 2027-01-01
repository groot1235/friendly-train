import { workspaceRead } from "@/db/queries/workspaces";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "cn";
import { requireWorkspaceContext } from "@/lib/auth";
import {
  getWorkspaceQuotaSnapshot,
  getOrCreateWorkspaceByClerkOrgId,
} from "@/db/queries/workspaces";
import {
  getCampaignApprovedCount,
  getCampaignById,
  listLeadsByCampaign,
} from "@/db/queries/campaigns";
import { getCampaignResearchSummary } from "@/db/queries/leads";
import {
  EXCLUSION_REASON_LABELS,
  type ExclusionReason,
} from "@/lib/csv-cleanup";
import { campaignIdSchema } from "@/lib/validators/campaigns";
import type { Campaign } from "@/db/schema";
import { StartResearchButton } from "@/components/campaigns/start-research-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const campaignStatusClasses: Record<Campaign["status"], string> = {
  draft: "border-border bg-muted text-muted-foreground",
  cleaning:
    "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
  researching:
    "border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300",
  ready:
    "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  pushed:
    "border-emerald-300 dark:border-emerald-500/30 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300",
};

type LeadFilter = "all" | "kept" | "dropped";

function normalizeFilter(value?: string): LeadFilter {
  if (value === "kept" || value === "dropped") return value;
  return "all";
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

async function CampaignDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filter?: string; page?: string }>;
}) {
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const parsedId = campaignIdSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const filter = normalizeFilter(resolvedSearchParams.filter);
  const { orgId } = await requireWorkspaceContext();
  const workspace = await getOrCreateWorkspaceByClerkOrgId(orgId);

  const campaign = await workspaceRead(
    getCampaignById(workspace.id, parsedId.data),
  );
  if (!campaign) {
    notFound();
  }

  const total =
    filter === "all"
      ? campaign.totalRows
      : filter === "kept"
        ? campaign.keptRows
        : campaign.droppedRows;
  const pages = Math.max(1, Math.ceil(total / 100));
  const page = Math.min(
    pages,
    Math.max(1, parseInt(resolvedSearchParams.page ?? "1", 10) || 1),
  );
  const [leadRows, approvedCount, researchSummary, quota] = await workspaceRead(
    Promise.all([
      listLeadsByCampaign(workspace.id, campaign.id, filter, page),
      getCampaignApprovedCount(workspace.id, campaign.id),
      getCampaignResearchSummary(workspace.id, campaign.id),
      getWorkspaceQuotaSnapshot(workspace.id),
    ]),
  );

  const { readyForReview, noSource, failed, pending, researching, blocked } =
    researchSummary;
  const processed = readyForReview + noSource + failed;
  const remaining = researching + pending;
  const totalResearch = processed + remaining;
  const stale = campaign.status === "researching" && campaign.stale;
  const running =
    !stale &&
    (researching > 0 || campaign.status === "researching") &&
    remaining > 0;
  const percent = totalResearch
    ? Math.round((100 * processed) / totalResearch)
    : 0;
  const filterTabs: Array<{ value: LeadFilter; label: string; count: number }> =
    [
      { value: "all", label: "All", count: campaign.totalRows },
      { value: "kept", label: "Kept", count: campaign.keptRows },
      { value: "dropped", label: "Dropped", count: campaign.droppedRows },
    ];

  return (
    <div className="space-y-4">
      <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5">
        <Link
          href="/dashboard"
          className="shrink-0 whitespace-nowrap text-[13px] text-neutral-500 hover:text-foreground"
        >
          Campaigns
        </Link>
        <ChevronRight className="size-3.5 shrink-0 text-neutral-400" />
        <h1
          title={campaign.name}
          className="truncate text-base font-semibold tracking-tight text-neutral-900"
        >
          {campaign.name}
        </h1>
        <Badge
          variant="outline"
          className={cn("capitalize", campaignStatusClasses[campaign.status])}
        >
          {campaign.status}
        </Badge>
      </header>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="max-w-2xl text-sm text-muted-foreground">
              <strong className="font-medium text-foreground">Offer:</strong>{" "}
              {campaign.offer}
            </p>
            <p className="max-w-2xl text-sm text-muted-foreground">
              <strong className="font-medium text-foreground">ICP:</strong>{" "}
              {campaign.icp}
            </p>
            <p className="text-xs text-muted-foreground">{quota.label}</p>
          </div>

          <div className="flex flex-wrap items-start gap-2 sm:pr-4">
            <StartResearchButton
              key={campaign.id}
              campaignId={campaign.id}
              dispatchId={campaign.dispatchId}
              stale={stale}
              summary={researchSummary}
              running={running}
            />
            <Link
              href={`/campaigns/${campaign.id}/review`}
              className={cn(
                buttonVariants({
                  variant:
                    researchSummary.retryableCount > 0 ? "outline" : "default",
                }),
                "tabular-nums",
              )}
            >
              Review queue
            </Link>
            <Link
              href={`/campaigns/${campaign.id}/export`}
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Export
            </Link>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-neutral-200 bg-neutral-200 sm:grid-cols-4">
        {(
          [
            ["Imported", campaign.totalRows],
            ["Kept", campaign.keptRows],
            ["Dropped", campaign.droppedRows],
            ["Approved", approvedCount],
          ] as const
        ).map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-2 bg-background px-4 py-3"
          >
            <dt className="text-xs text-neutral-600">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {value.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>

      {researchSummary.blocked > 0 && (
        <p role="status" className="text-xs text-muted-foreground">
          Research stopped for {researchSummary.blocked} leads. Check billing
          and research spending limits with support.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="font-semibold uppercase tracking-wider text-muted-foreground">
            Research
          </span>
          <span className="tabular-nums text-muted-foreground">
            Pending:{" "}
            <strong className="font-semibold text-foreground">
              {researchSummary.pending}
            </strong>
          </span>
          <span className="tabular-nums text-muted-foreground">
            Researching:{" "}
            <strong className="font-semibold text-blue-700 dark:text-blue-300">
              {researchSummary.researching}
            </strong>
          </span>
          <span className="tabular-nums text-muted-foreground">
            Ready:{" "}
            <strong className="font-semibold text-emerald-700 dark:text-emerald-300">
              {researchSummary.readyForReview}
            </strong>
          </span>
          <span className="tabular-nums text-muted-foreground">
            No Source:{" "}
            <strong className="font-semibold text-amber-700 dark:text-amber-300">
              {researchSummary.noSource}
            </strong>
          </span>
          <span className="tabular-nums text-muted-foreground">
            Failed:{" "}
            <strong className="font-semibold text-rose-700 dark:text-rose-300">
              {researchSummary.failed}
            </strong>
          </span>
        </div>

        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          API Cost: {formatCents(researchSummary.totalApiCostCents)}
        </span>
        {running && (
          <div className="w-full space-y-2 text-muted-foreground">
            <div className="flex flex-wrap justify-between gap-1">
              <span>
                Research continues in the background · {remaining} remaining
              </span>
              <span className="tabular-nums">
                {processed} of {totalResearch} processed · {percent}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Research processed"
              aria-valuenow={processed}
              aria-valuemax={totalResearch}
              className="h-1 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full bg-blue-500 motion-safe:transition-[width]"
                style={{ width: percent + "%" }}
              />
            </div>
          </div>
        )}
        {!remaining && failed > 0 && (
          <p className="w-full text-muted-foreground">
            {readyForReview + noSource} drafts ready · {failed - blocked}{" "}
            retryable · {blocked} blocked by limits
          </p>
        )}
      </div>

      {/* Leads Table with Filter Tabs */}
      <Card className="border border-border bg-card ring-0">
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Leads</CardTitle>
            <CardDescription>
              Showing {leadRows.length} {filter === "all" ? "" : `${filter} `}
              lead{leadRows.length === 1 ? "" : "s"}.
            </CardDescription>
          </div>

          <div className="inline-flex max-w-full flex-wrap items-center rounded-lg border border-border bg-muted/50 p-1">
            {filterTabs.map((tab) => {
              const active = filter === tab.value;
              const href =
                tab.value === "all"
                  ? `/campaigns/${campaign.id}`
                  : `/campaigns/${campaign.id}?filter=${tab.value}`;
              return (
                <Link
                  key={tab.value}
                  href={href}
                  className={cn(
                    "shrink-0 rounded-md px-2 py-1 text-xs font-medium transition-colors tabular-nums",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label} ({tab.count})
                </Link>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {leadRows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No {filter === "all" ? "" : `${filter} `}leads in this campaign.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="px-5">Company</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Website</TableHead>
                  <TableHead>Cleanup</TableHead>
                  <TableHead>Research</TableHead>
                  <TableHead className="px-5">Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leadRows.map((lead) => {
                  const fullName = [lead.firstName, lead.lastName]
                    .filter(Boolean)
                    .join(" ");
                  const reasonLabel = lead.exclusionReason
                    ? (EXCLUSION_REASON_LABELS[
                        lead.exclusionReason as ExclusionReason
                      ] ?? lead.exclusionReason)
                    : "—";

                  return (
                    <TableRow key={lead.id} className="border-border">
                      <TableCell className="px-5 font-medium text-foreground">
                        {lead.company || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {fullName || "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-foreground">
                        {lead.email.startsWith("__invalid_row_")
                          ? "(empty)"
                          : lead.email}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {lead.website || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize",
                            lead.exclusionStatus === "kept"
                              ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                              : "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300",
                          )}
                        >
                          {lead.exclusionStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {lead.exclusionStatus === "dropped" ? (
                          "—"
                        ) : lead.researchStatus === "researching" ? (
                          <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-300">
                            <Loader2
                              aria-hidden
                              className="size-3 motion-safe:animate-spin"
                            />
                            Researching
                          </span>
                        ) : lead.researchStatus === "ready_for_review" ? (
                          "Ready"
                        ) : lead.researchStatus === "no_source" ? (
                          "No source"
                        ) : lead.researchStatus === "failed" ? (
                          (blocked > 0 && lead.researchStage === "blocked") ||
                          lead.apiCostCents >= 9 ? (
                            "Limit reached"
                          ) : (
                            <span className="text-destructive">Failed</span>
                          )
                        ) : (
                          "Pending"
                        )}
                      </TableCell>
                      <TableCell className="px-5 text-xs text-muted-foreground">
                        {reasonLabel}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {pages > 1 && (
            <nav
              aria-label="Lead pages"
              className="flex justify-center gap-4 p-3 text-xs"
            >
              {page > 1 && (
                <Link href={`?filter=${filter}&page=${page - 1}`}>
                  Previous
                </Link>
              )}{" "}
              Page {page} of {pages}
              {page < pages && (
                <Link href={`?filter=${filter}&page=${page + 1}`}>Next</Link>
              )}
            </nav>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filter?: string; page?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-md bg-muted" />
          <div className="grid gap-4 sm:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-xl border border-border bg-card"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
        </div>
      }
    >
      <CampaignDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
