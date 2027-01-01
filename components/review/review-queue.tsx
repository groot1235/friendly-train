"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "cn";
import {
  bulkApproveAction,
  reviewLeadAction,
  saveDraftEditsAction,
} from "@/app/(app)/campaigns/[id]/review/actions";
import {
  REJECTION_REASON_LABELS,
  REJECTION_REASONS,
  type RejectionReason,
} from "@/lib/validators/review";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";

export interface ReviewQueueLead {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  title: string | null;
  website: string | null;
  researchStatus: string;
  reviewStatus: "needs_review" | "approved" | "rejected";
  rejectionReason: string | null;
  apiCostCents: number;
  claim: string | null;
  sourceUrl: string | null;
  sourceSnippet: string | null;
  touch1: string;
  touch2: string;
  touch3: string;
  touch4: string;
  editedAt: string | null;
}

type FilterKey = "needs_review" | "approved" | "rejected" | "no_source" | "all";
type TouchKey = "touch1" | "touch2" | "touch3" | "touch4";

const TOUCH_TABS: Array<{ key: TouchKey; label: string }> = [
  { key: "touch1", label: "Touch 1" },
  { key: "touch2", label: "Touch 2" },
  { key: "touch3", label: "Touch 3" },
  { key: "touch4", label: "Touch 4" },
];

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function getSafeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const trimmed = raw.trim();
    const withProtocol =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ReviewQueue({
  quotaLabel,
  campaignId,
  campaignName,
  initialLeads,
}: {
  campaignId: string;
  campaignName: string;
  quotaLabel: string;
  initialLeads: ReviewQueueLead[];
}) {
  const [leads, setLeads] = React.useState<ReviewQueueLead[]>(initialLeads);
  const [filter, setFilter] = React.useState<FilterKey>("needs_review");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [activeTouch, setActiveTouch] = React.useState<TouchKey>("touch1");
  const [rejectPickerOpen, setRejectPickerOpen] = React.useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = React.useState(false);
  const [isBulkPending, setIsBulkPending] = React.useState(false);
  const [isSavingDraft, setIsSavingDraft] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [dirtyLeadIds, setDirtyLeadIds] = React.useState<
    Record<string, boolean>
  >({});
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const counts = React.useMemo(() => {
    let needsReview = 0;
    let approved = 0;
    let rejected = 0;
    let noSource = 0;

    for (const lead of leads) {
      if (lead.reviewStatus === "needs_review") needsReview += 1;
      if (lead.reviewStatus === "approved") approved += 1;
      if (lead.reviewStatus === "rejected") rejected += 1;
      if (lead.researchStatus === "no_source") noSource += 1;
    }

    return {
      needsReview,
      approved,
      rejected,
      noSource,
      total: leads.length,
    };
  }, [leads]);

  const filteredLeads = React.useMemo(() => {
    switch (filter) {
      case "needs_review":
        return leads.filter((l) => l.reviewStatus === "needs_review");
      case "approved":
        return leads.filter((l) => l.reviewStatus === "approved");
      case "rejected":
        return leads.filter((l) => l.reviewStatus === "rejected");
      case "no_source":
        return leads.filter((l) => l.researchStatus === "no_source");
      case "all":
        return leads;
    }
  }, [leads, filter]);

  const safeIndex =
    filteredLeads.length === 0
      ? 0
      : Math.min(selectedIndex, filteredLeads.length - 1);
  const activeLead = filteredLeads[safeIndex] ?? null;

  const [bulkSize, setBulkSize] = React.useState(500);
  const approvableInView = React.useMemo(
    () =>
      filteredLeads
        .filter((l) => l.reviewStatus !== "approved")
        .slice(0, bulkSize),
    [filteredLeads, bulkSize],
  );

  const reviewedCount = counts.approved + counts.rejected;
  const progressPct =
    counts.total > 0 ? Math.round((reviewedCount / counts.total) * 100) : 0;

  const handleFilterChange = (nextFilter: FilterKey) => {
    setFilter(nextFilter);
    setSelectedIndex(0);
    setRejectPickerOpen(false);
    setFeedback(null);
  };

  const handlePrev = React.useCallback(() => {
    setRejectPickerOpen(false);
    setSelectedIndex((idx) => Math.max(0, idx - 1));
  }, []);

  const handleNext = React.useCallback(() => {
    setRejectPickerOpen(false);
    setSelectedIndex((idx) =>
      Math.min(Math.max(0, filteredLeads.length - 1), idx + 1),
    );
  }, [filteredLeads.length]);

  const applyDecision = React.useCallback(
    async (
      lead: ReviewQueueLead,
      decision: "approved" | "rejected" | "needs_review",
      rejectionReason?: RejectionReason,
    ) => {
      setRejectPickerOpen(false);
      setFeedback(null);

      const previousStatus = lead.reviewStatus;
      const previousReason = lead.rejectionReason;
      const optimisticReason =
        decision === "rejected" ? (rejectionReason ?? "other") : null;

      // Optimistic update for instant keyboard flow.
      setLeads((prev) =>
        prev.map((item) =>
          item.id === lead.id
            ? {
                ...item,
                reviewStatus: decision,
                rejectionReason: optimisticReason,
              }
            : item,
        ),
      );

      // If staying in a filter where the lead remains visible (e.g. All / No source),
      // advance manually to the next row.
      if (filter === "all" || filter === "no_source") {
        setSelectedIndex((idx) =>
          Math.min(Math.max(0, filteredLeads.length - 1), idx + 1),
        );
      }

      const result = await reviewLeadAction({
        campaignId,
        leadId: lead.id,
        decision,
        rejectionReason:
          decision === "rejected" ? (rejectionReason ?? "other") : null,
      });

      if (!result.ok) {
        // Roll back on server failure.
        setLeads((prev) =>
          prev.map((item) =>
            item.id === lead.id
              ? {
                  ...item,
                  reviewStatus: previousStatus,
                  rejectionReason: previousReason,
                }
              : item,
          ),
        );
        setFeedback({ type: "error", text: result.error });
        return;
      }

      setFeedback({
        type: "success",
        text:
          decision === "approved"
            ? `Approved ${lead.company || lead.email}.`
            : decision === "rejected"
              ? `Rejected (${REJECTION_REASON_LABELS[rejectionReason ?? "other"]}).`
              : "Moved back to Needs review.",
      });
    },
    [campaignId, filter, filteredLeads.length],
  );

  const handleTouchChange = (leadId: string, key: TouchKey, value: string) => {
    setLeads((prev) =>
      prev.map((item) =>
        item.id === leadId ? { ...item, [key]: value } : item,
      ),
    );
    setDirtyLeadIds((prev) => ({ ...prev, [leadId]: true }));
  };

  const handleSaveDraft = async () => {
    if (!activeLead) return;
    setIsSavingDraft(true);
    setFeedback(null);

    const result = await saveDraftEditsAction({
      campaignId,
      leadId: activeLead.id,
      touch1: activeLead.touch1,
      touch2: activeLead.touch2,
      touch3: activeLead.touch3,
      touch4: activeLead.touch4,
    });

    setIsSavingDraft(false);

    if (!result.ok) {
      setFeedback({ type: "error", text: result.error });
      return;
    }

    setLeads((prev) =>
      prev.map((item) =>
        item.id === activeLead.id
          ? { ...item, editedAt: result.editedAt, reviewStatus:item.reviewStatus==="approved"?"needs_review" as const:item.reviewStatus }
          : item,
      ),
    );
    setDirtyLeadIds((prev) => ({ ...prev, [activeLead.id]: false }));
    setFeedback({ type: "success", text: "Draft edits saved." });
  };

  const handleBulkApproveConfirm = async () => {
    if (approvableInView.length === 0) {
      setBulkDialogOpen(false);
      return;
    }

    setIsBulkPending(true);
    setFeedback(null);
    const targetIds = approvableInView.map((l) => l.id);

    const result = await bulkApproveAction({
      campaignId,
      leadIds: targetIds,
    });

    setIsBulkPending(false);
    setBulkDialogOpen(false);

    if (!result.ok) {
      setFeedback({ type: "error", text: result.error });
      return;
    }

    const idSet = new Set(targetIds);
    setLeads((prev) =>
      prev.map((item) =>
        idSet.has(item.id)
          ? { ...item, reviewStatus: "approved", rejectionReason: null }
          : item,
      ),
    );
    setSelectedIndex(0);
    setFeedback({
      type: "success",
      text: `Approved ${result.updatedCount} lead${result.updatedCount === 1 ? "" : "s"}.`,
    });
  };

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (bulkDialogOpen) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditingField =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        Boolean(target?.isContentEditable);

      if (event.key === "Escape") {
        if (isEditingField) {
          target?.blur();
        }
        setRejectPickerOpen(false);
        return;
      }

      if (isEditingField || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (!activeLead) return;

      if (rejectPickerOpen && ["1", "2", "3", "4", "5"].includes(event.key)) {
        event.preventDefault();
        const reason = REJECTION_REASONS[Number(event.key) - 1];
        if (reason) {
          void applyDecision(activeLead, "rejected", reason);
        }
        return;
      }

      const lower = event.key.toLowerCase();
      if (lower === "j") {
        event.preventDefault();
        void applyDecision(activeLead, "approved");
      } else if (lower === "k") {
        event.preventDefault();
        setRejectPickerOpen((open) => !open);
      } else if (lower === "e") {
        event.preventDefault();
        textareaRef.current?.focus();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeLead,
    applyDecision,
    bulkDialogOpen,
    handleNext,
    handlePrev,
    rejectPickerOpen,
  ]);

  const filterTabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "needs_review", label: "Needs review", count: counts.needsReview },
    { key: "approved", label: "Approved", count: counts.approved },
    { key: "rejected", label: "Rejected", count: counts.rejected },
    { key: "no_source", label: "No source", count: counts.noSource },
    { key: "all", label: "All", count: counts.total },
  ];

  const hasVerifiedSource = Boolean(activeLead?.sourceUrl && activeLead?.claim);
  const safeLeadWebsite = getSafeExternalUrl(activeLead?.website ?? null);
  const safeSourceUrl = getSafeExternalUrl(activeLead?.sourceUrl ?? null);
  const isDirty = activeLead ? Boolean(dirtyLeadIds[activeLead.id]) : false;

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        <header className="-mx-4 flex min-h-[50px] items-center gap-2 border-b border-neutral-200 px-4 py-2 sm:-mx-5 sm:px-5 flex-wrap">
          <Link
            href={`/campaigns/${campaignId}`}
            className="max-w-[45%] truncate text-[13px] text-neutral-500 hover:text-foreground"
          >
            {campaignName}
          </Link>
          <ChevronRight className="size-3.5 shrink-0 text-neutral-400" />
          <h1 className="text-base font-semibold tracking-tight text-neutral-900">
            Review queue
          </h1>
          {counts.total > 0 && (
            <Button
              className="ml-auto"
              type="button"
              variant="outline"
              disabled={bulkSize > 0 && approvableInView.length === 0}
              onClick={() => setBulkDialogOpen(true)}
            >
              <CheckCheck className="size-4 text-emerald-700 dark:text-emerald-300" />
              Bulk approve ({approvableInView.length})
            </Button>
          )}
        </header>
        <p className="text-xs text-muted-foreground">{quotaLabel}</p>

        {counts.total > 0 && (
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {reviewedCount}/{counts.total} reviewed ({progressPct}%)
            </span>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[var(--workspace-chart)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Filter Tabs & Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {counts.total > 0 && (
          <div className="inline-flex flex-wrap items-center rounded-lg border border-border bg-muted/50 p-0.5">
            {filterTabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleFilterChange(tab.key)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors tabular-nums",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        )}

        {feedback && (
          <p
            className={cn(
              "text-xs font-medium",
              feedback.type === "error"
                ? "text-rose-700 dark:text-rose-300"
                : "text-emerald-700 dark:text-emerald-300",
            )}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* Main Split Pane or Empty State */}
      {!activeLead ? (
        <Card className="border border-border bg-card ring-0">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            {counts.total === 0 ? (
              <>
                <h2 className="text-base font-semibold">No drafts yet</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Start research on the campaign page. Drafts will appear here
                  as they’re ready.
                </p>
                <Link
                  href={`/campaigns/${campaignId}`}
                  className={cn(buttonVariants({ size: "sm" }), "mt-4")}
                >
                  Back to campaign
                </Link>
              </>
            ) : filter === "needs_review" ? (
              <>
                <div className="inline-flex size-11 items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="size-5" />
                </div>
                <h2 className="mt-4 text-lg font-semibold tracking-tight text-foreground">
                  All caught up
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
                  <strong className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {counts.approved} approved
                  </strong>{" "}
                  ·{" "}
                  <strong className="font-semibold text-foreground">
                    {counts.rejected} rejected
                  </strong>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Rejecting a previously approved draft does not restore credit.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <Link
                    href={`/campaigns/${campaignId}/export`}
                    className={cn(
                      buttonVariants({ size: "default" }),
                      "bg-primary text-primary-foreground hover:bg-primary/90",
                    )}
                  >
                    Export campaign
                  </Link>
                  <Link
                    href={`/campaigns/${campaignId}`}
                    className={cn(buttonVariants({ variant: "outline" }))}
                  >
                    Back to campaign
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  No leads in this filter right now.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => handleFilterChange("all")}
                >
                  Show All Leads ({counts.total})
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden border border-border bg-card py-0 ring-0">
          <div className="grid lg:grid-cols-12">
            {/* Left Pane: Email Drafts */}
            <div className="flex flex-col justify-between border-b border-border min-w-0 p-4 lg:col-span-7 lg:border-r lg:border-b-0">
              <div className="space-y-4">
                {/* Lead Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-foreground">
                      {[activeLead.firstName, activeLead.lastName]
                        .filter(Boolean)
                        .join(" ") || activeLead.email}
                      {activeLead.title || activeLead.company ? (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          ·{" "}
                          {[activeLead.title, activeLead.company]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      ) : null}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
                      <span>{activeLead.email}</span>
                      {safeLeadWebsite && (
                        <a
                          href={safeLeadWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground"
                        >
                          {activeLead.website}
                          <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeLead.researchStatus === "no_source" && (
                      <Badge
                        variant="outline"
                        className="border-border bg-muted text-muted-foreground"
                      >
                        No source
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={cn(
                        activeLead.reviewStatus === "approved" &&
                          "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                        activeLead.reviewStatus === "rejected" &&
                          "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300",
                        activeLead.reviewStatus === "needs_review" &&
                          "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
                      )}
                    >
                      {activeLead.reviewStatus === "approved"
                        ? "Approved"
                        : activeLead.reviewStatus === "rejected"
                          ? `Rejected${
                              activeLead.rejectionReason
                                ? ` · ${
                                    REJECTION_REASON_LABELS[
                                      activeLead.rejectionReason as RejectionReason
                                    ] ?? activeLead.rejectionReason
                                  }`
                                : ""
                            }`
                          : "Needs review"}
                    </Badge>
                  </div>
                </div>

                {/* Touch Tabs */}
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {TOUCH_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTouch(tab.key)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          activeTouch === tab.key
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {isDirty && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Unsaved
                      </span>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={!isDirty || isSavingDraft}
                      onClick={handleSaveDraft}
                    >
                      <Save className="size-3" />
                      {isSavingDraft ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </div>

                {/* Editable Draft Textarea */}
                <Textarea
                  ref={textareaRef}
                  value={activeLead[activeTouch]}
                  onChange={(e) =>
                    handleTouchChange(
                      activeLead.id,
                      activeTouch,
                      e.target.value,
                    )
                  }
                  aria-label={`Edit ${activeTouch}`}
                  placeholder="Write email copy..."
                  className="min-h-60 font-sans text-sm leading-relaxed"
                />
              </div>

              {/* Action Bar */}
              <div className="mt-5 space-y-3 border-t border-border pt-4">
                {rejectPickerOpen && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/15 p-2.5">
                    <span className="mr-1 text-xs font-medium text-rose-900 dark:text-rose-300">
                      Rejection reason:
                    </span>
                    {REJECTION_REASONS.map((reason, idx) => (
                      <Button
                        key={reason}
                        type="button"
                        variant="outline"
                        size="xs"
                        className="border-rose-200 dark:border-rose-500/30 bg-background text-rose-900 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/15"
                        onClick={() =>
                          void applyDecision(activeLead, "rejected", reason)
                        }
                      >
                        <Kbd className="mr-1">{idx + 1}</Kbd>
                        {REJECTION_REASON_LABELS[reason]}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setRejectPickerOpen(false)}
                      aria-label="Close reason picker"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="bg-emerald-700 text-white hover:bg-emerald-800"
                      onClick={() => void applyDecision(activeLead, "approved")}
                    >
                      <Check className="size-3.5" />
                      Approve
                      <Kbd className="ml-1 bg-emerald-800/80 text-emerald-50">
                        J
                      </Kbd>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => textareaRef.current?.focus()}
                    >
                      <Pencil className="size-3.5" />
                      Edit
                      <Kbd className="ml-1">E</Kbd>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRejectPickerOpen((open) => !open)}
                    >
                      Skip / Reject
                      <Kbd className="ml-1">K</Kbd>
                    </Button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={safeIndex === 0}
                      onClick={handlePrev}
                      aria-label="Previous lead"
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <span className="min-w-16 text-center font-mono text-xs text-muted-foreground tabular-nums">
                      {safeIndex + 1} of {filteredLeads.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={safeIndex >= filteredLeads.length - 1}
                      onClick={handleNext}
                      aria-label="Next lead"
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Pane: Proof Card */}
            <div className="flex flex-col justify-between bg-neutral-50 min-w-0 p-4 lg:col-span-5">
              {hasVerifiedSource && safeSourceUrl ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-200">
                      <ShieldCheck className="size-3.5 text-emerald-700 dark:text-emerald-300" />
                      Source verified
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Factual claim
                    </p>
                    <p className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/15 px-3.5 py-2.5 text-sm font-medium text-emerald-950 dark:text-emerald-300">
                      {activeLead.claim}
                    </p>
                  </div>

                  {activeLead.sourceSnippet && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Source snippet
                      </p>
                      <blockquote className="rounded-lg border border-border bg-background p-3.5 text-xs leading-relaxed text-muted-foreground">
                        {activeLead.sourceSnippet}
                      </blockquote>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Verified public URL
                    </p>
                    <a
                      href={safeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full justify-between font-mono text-xs",
                      )}
                    >
                      <span className="truncate">{activeLead.sourceUrl}</span>
                      <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground ring-1 ring-border">
                      <AlertCircle className="size-3.5" />
                      No source found
                    </span>
                  </div>

                  <div className="rounded-lg border border-border bg-background p-4 text-sm leading-relaxed text-muted-foreground">
                    No verifiable public source was found — plain relevance
                    opener used with zero invented facts.
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3 font-mono text-[11px] text-muted-foreground">
                <span className="tabular-nums">
                  Research cost: {formatCents(activeLead.apiCostCents)}
                </span>
                {activeLead.editedAt && (
                  <span>
                    Edited {new Date(activeLead.editedAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Bulk Approve Confirmation */}
      <AlertDialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Approve {approvableInView.length} lead
              {approvableInView.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {quotaLabel}. This will mark the first {approvableInView.length}{" "}
              unapproved lead
              {approvableInView.length === 1 ? "" : "s"} currently visible in
              this filter as <strong>Approved</strong>. Nothing sends
              automatically.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-center justify-between gap-2 text-xs">
            Maximum drafts (1–500)
            <input
              type="number"
              min={1}
              max={500}
              value={bulkSize || ""}
              onChange={(e) =>
                setBulkSize(
                  Math.min(
                    500,
                    Math.max(0, Math.floor(Number(e.target.value))),
                  ),
                )
              }
              className="h-8 w-24 rounded-md border bg-background px-2"
            />
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBulkPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isBulkPending || !approvableInView.length}
              onClick={() => void handleBulkApproveConfirm()}
              className="bg-emerald-700 text-white hover:bg-emerald-800"
            >
              {isBulkPending
                ? "Approving..."
                : `Approve ${approvableInView.length}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
