import type {
  DashboardCampaignRow,
  DashboardOverview,
} from "@/db/queries/workspaces";

export type CampaignActionIntent =
  | "review"
  | "export"
  | "issues"
  | "progress"
  | "setup"
  | "view";

export interface CampaignPrimaryAction {
  label: string;
  mobileLabel: string;
  href: string;
  intent: CampaignActionIntent;
}

export function getCampaignPrimaryAction(
  campaign: DashboardCampaignRow
): CampaignPrimaryAction {
  // Prioritize pending review whenever drafts are waiting, even during ongoing research.
  if (campaign.needsReviewCount > 0) {
    return {
      label: `Review ${campaign.needsReviewCount}`,
      mobileLabel: `Review ${campaign.needsReviewCount} draft${campaign.needsReviewCount === 1 ? "" : "s"}`,
      href: `/campaigns/${campaign.id}/review`,
      intent: "review",
    };
  }

  if (campaign.failedResearchCount > 0 && campaign.status !== "researching") {
    return {
      label: "View issues",
      mobileLabel: `View ${campaign.failedResearchCount} issue${campaign.failedResearchCount === 1 ? "" : "s"}`,
      href: `/campaigns/${campaign.id}`,
      intent: "issues",
    };
  }

  if (campaign.status === "researching") {
    return {
      label: "View progress",
      mobileLabel: "View progress",
      href: `/campaigns/${campaign.id}`,
      intent: "progress",
    };
  }

  if (campaign.unpushedApprovedCount > 0) {
    return {
      label: "Export / Push",
      mobileLabel: `Export / Push (${campaign.unpushedApprovedCount})`,
      href: `/campaigns/${campaign.id}/export`,
      intent: "export",
    };
  }

  if (campaign.status === "draft" || campaign.status === "cleaning") {
    return {
      label: "Continue",
      mobileLabel: "Continue setup",
      href: `/campaigns/${campaign.id}`,
      intent: "setup",
    };
  }

  const reviewedCount = campaign.approvedCount + campaign.rejectedCount;
  if (reviewedCount > 0 && campaign.approvedCount === 0) {
    return {
      label: "View",
      mobileLabel: "View results",
      href: `/campaigns/${campaign.id}`,
      intent: "view",
    };
  }

  return {
    label: "View",
    mobileLabel: "View campaign",
    href: `/campaigns/${campaign.id}`,
    intent: "view",
  };
}

export interface CampaignStatusMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
  textClass: string;
}

export function getCampaignStatusMeta(
  campaign: DashboardCampaignRow
): CampaignStatusMeta {
  if (campaign.status === "researching") {
    return {
      label: "Researching",
      badgeClass: "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300",
      dotClass: "bg-[#2D52E6]",
      textClass: "text-foreground",
    };
  }

  if (campaign.status === "pushed") {
    if (campaign.unpushedApprovedCount > 0) {
      return {
        label: "Partially pushed",
        badgeClass: "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
        dotClass: "bg-amber-500",
        textClass: "text-neutral-600",
      };
    }
    return {
      label: "Pushed",
      badgeClass: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      dotClass: "bg-emerald-600/80",
      textClass: "text-neutral-600",
    };
  }

  if (campaign.status === "ready") {
    if (campaign.needsReviewCount > 0) {
      return {
        label: "Needs review",
        badgeClass: "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300",
        dotClass: "bg-[#2D52E6]",
        textClass: "text-foreground",
      };
    }
    if (campaign.failedResearchCount > 0) {
      return {
        label: "Needs attention",
        badgeClass: "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300",
        dotClass: "bg-red-500",
        textClass: "text-red-700 dark:text-red-300",
      };
    }
    return {
      label: "Ready",
      badgeClass: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      dotClass: "bg-emerald-600",
      textClass: "text-foreground",
    };
  }

  if (campaign.status === "cleaning") {
    return {
      label: "Cleaning",
      badgeClass: "bg-neutral-100 text-neutral-600",
      dotClass: "bg-[#A3A3A3]",
      textClass: "text-neutral-600",
    };
  }

  return {
    label: "Draft",
    badgeClass: "bg-neutral-100 text-neutral-600",
    dotClass: "bg-[#A3A3A3]",
    textClass: "text-neutral-600",
  };
}

export interface CampaignProgressMeta {
  kind: "research" | "review" | "pushed" | "none";
  current: number;
  total: number;
  percent: number;
  label: string;
  secondary: string | null;
  barClass: string;
}

export function getCampaignProgressMeta(
  campaign: DashboardCampaignRow
): CampaignProgressMeta {
  const reviewableTotal = campaign.researchCompletedCount;
  const reviewedCount = campaign.approvedCount + campaign.rejectedCount;

  if (campaign.status === "researching") {
    const total = Math.max(campaign.keptRows, 0);
    const done = campaign.researchCompletedCount;
    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    return {
      kind: "research",
      current: done,
      total,
      percent,
      label: total > 0 ? `${done}/${total}` : "0",
      secondary:
        campaign.failedResearchCount > 0
          ? `${campaign.failedResearchCount} failed`
          : `${percent}% researched`,
      barClass: "bg-[#2D52E6]",
    };
  }

  if (campaign.status === "pushed" && campaign.needsReviewCount === 0) {
    const total = Math.max(campaign.approvedCount, campaign.pushedCount);
    const percent =
      total > 0 ? Math.min(100, Math.round((campaign.pushedCount / total) * 100)) : 0;
    return {
      kind: "pushed",
      current: campaign.pushedCount,
      total,
      percent,
      label: total > 0 ? `${campaign.pushedCount}/${total}` : "0",
      secondary:
        campaign.unpushedApprovedCount > 0
          ? `${campaign.unpushedApprovedCount} unpushed`
          : "All approved pushed",
      barClass: "bg-emerald-600",
    };
  }

  if (reviewableTotal > 0) {
    const percent = Math.min(
      100,
      Math.round((reviewedCount / reviewableTotal) * 100)
    );
    return {
      kind: "review",
      current: reviewedCount,
      total: reviewableTotal,
      percent,
      label: `${reviewedCount}/${reviewableTotal}`,
      secondary:
        campaign.needsReviewCount > 0
          ? `${campaign.needsReviewCount} left`
          : campaign.failedResearchCount > 0
            ? `${campaign.failedResearchCount} failed`
            : "Reviewed",
      barClass:
        campaign.needsReviewCount > 0 ? "bg-[#2D52E6]" : "bg-emerald-600",
    };
  }

  if (campaign.failedResearchCount > 0) {
    return {
      kind: "research",
      current: 0,
      total: campaign.keptRows,
      percent: 0,
      label: `0/${campaign.keptRows}`,
      secondary: `${campaign.failedResearchCount} failed`,
      barClass: "bg-red-500",
    };
  }

  return {
    kind: "none",
    current: 0,
    total: 0,
    percent: 0,
    label: campaign.status === "draft" ? "Not started" : "—",
    secondary: null,
    barClass: "bg-[#D5DCE6]",
  };
}

export type AttentionItem =
  | {
      kind: "plan";
      tone: "warning";
      title: string;
      description: string;
      primaryLabel: string;
      primaryHref: string;
      secondaryAction?: { label: string; kind: "filter_all" };
    }
  | {
      kind: "quota";
      tone: "warning";
      title: string;
      description: string;
      primaryLabel: string;
      primaryHref: string;
    }
  | {
      kind: "review";
      tone: "info";
      title: string;
      description?: string;
      primaryLabel: string;
      primaryHref?: string;
      clientAction?: "filter_needs_review";
    }
  | {
      kind: "failed";
      tone: "danger";
      title: string;
      description?: string;
      primaryLabel: string;
      primaryHref?: string;
      clientAction?: "filter_failed";
    }
  | {
      kind: "researching";
      tone: "info";
      title: string;
      description?: string;
      primaryLabel: string;
      primaryHref?: string;
      clientAction?: "filter_researching";
    };

export function getDashboardAttention(
  overview: DashboardOverview
): AttentionItem | null {
  if (overview.planStatus === "paused" || overview.planStatus === "canceled") {
    return {
      kind: "plan",
      tone: "warning",
      title:
        overview.planStatus === "paused"
          ? "Your subscription is paused."
          : "Your subscription is canceled.",
      description:
        "Starting new research is paused. Existing drafts, sources, and CSV exports stay accessible.",
      primaryLabel: "Manage billing",
      primaryHref: "/settings/billing",
      secondaryAction: { label: "View campaigns", kind: "filter_all" },
    };
  }

  if (
    overview.approvalLimit > 0 &&
    overview.approvedCount >= overview.approvalLimit
  ) {
    return {
      kind: "quota",
      tone: "warning",
      title: "You’ve reached your approval limit.",
      description: `${overview.approvedCount.toLocaleString()} of ${overview.approvalLimit.toLocaleString()} approvals used. Existing reviews and CSV exports remain open.`,
      primaryLabel: "Manage billing",
      primaryHref: "/settings/billing",
    };
  }

  if (overview.needsReviewCount > 0) {
    const singleReviewCampaign =
      overview.campaignsNeedingReview === 1
        ? overview.campaigns.find((c) => c.needsReviewCount > 0)
        : undefined;

    const draftWord = overview.needsReviewCount === 1 ? "draft is" : "drafts are";
    return {
      kind: "review",
      tone: "info",
      title: singleReviewCampaign
        ? `${overview.needsReviewCount.toLocaleString()} ${draftWord} ready for review in ${singleReviewCampaign.name}.`
        : `${overview.needsReviewCount.toLocaleString()} ${draftWord} ready for review across ${overview.campaignsNeedingReview} campaigns.`,
      primaryLabel: "Review drafts",
      ...(singleReviewCampaign
        ? { primaryHref: `/campaigns/${singleReviewCampaign.id}/review` }
        : { clientAction: "filter_needs_review" as const }),
    };
  }

  if (overview.failedResearchLeads > 0) {
    const campaignsWithFailures = overview.campaigns.filter(
      (c) => c.failedResearchCount > 0
    );
    const singleFailed =
      campaignsWithFailures.length === 1 ? campaignsWithFailures[0] : undefined;

    const leadWord = overview.failedResearchLeads === 1 ? "lead needs" : "leads need";
    return {
      kind: "failed",
      tone: "danger",
      title: `${overview.failedResearchLeads.toLocaleString()} ${leadWord} attention after research failed.`,
      primaryLabel: singleFailed ? "View campaign" : "View affected campaigns",
      ...(singleFailed
        ? { primaryHref: `/campaigns/${singleFailed.id}` }
        : { clientAction: "filter_failed" as const }),
    };
  }

  if (overview.researchingCampaigns > 0) {
    const active = overview.campaigns.filter((c) => c.status === "researching");
    const done = active.reduce((sum, c) => sum + c.researchCompletedCount, 0);
    const total = active.reduce((sum, c) => sum + c.keptRows, 0);
    const singleActive = active.length === 1 ? active[0] : undefined;

    return {
      kind: "researching",
      tone: "info",
      title: `Research is running for ${overview.researchingCampaigns} campaign${overview.researchingCampaigns === 1 ? "" : "s"}.`,
      description:
        total > 0 ? `${done.toLocaleString()} of ${total.toLocaleString()} eligible leads completed.` : undefined,
      primaryLabel: "View progress",
      ...(singleActive
        ? { primaryHref: `/campaigns/${singleActive.id}` }
        : { clientAction: "filter_researching" as const }),
    };
  }

  return null;
}

export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatPlanLabel(
  status: DashboardOverview["planStatus"]
): string {
  switch (status) {
    case "trial":
      return "Free trial";
    case "active":
      return "Team plan";
    case "paused":
      return "Paused";
    case "canceled":
      return "Canceled";
  }
}
