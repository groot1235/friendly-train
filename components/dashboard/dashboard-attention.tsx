"use client";

import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  MailCheck,
} from "lucide-react";
import { cn } from "cn";
import type { AttentionItem } from "@/lib/dashboard";

const TONE_CLASSES: Record<
  AttentionItem["tone"],
  { wrapper: string; iconWrap: string; icon: string; action: string }
> = {
  info: {
    wrapper: "border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15",
    iconWrap: "bg-blue-100 dark:bg-blue-500/15 text-workspace-link",
    icon: "text-workspace-link",
    action: "text-workspace-link hover:text-workspace-link",
  },
  warning: {
    wrapper: "border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/15",
    iconWrap: "bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
    icon: "text-amber-700 dark:text-amber-300",
    action: "text-amber-900 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-300",
  },
  danger: {
    wrapper: "border-red-200 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/15",
    iconWrap: "bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300",
    icon: "text-red-600 dark:text-red-300",
    action: "text-red-800 dark:text-red-300 hover:text-red-950 dark:hover:text-red-300",
  },
};

export function DashboardAttention({
  item,
  onClientAction,
}: {
  item: AttentionItem;
  onClientAction: (
    action: "filter_all" | "filter_needs_review" | "filter_failed" | "filter_researching"
  ) => void;
}) {
  const tone = TONE_CLASSES[item.tone];
  const Icon =
    item.kind === "review"
      ? MailCheck
      : item.kind === "researching"
        ? Clock
        : item.kind === "failed"
          ? AlertCircle
          : AlertTriangle;

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-lg border px-4 py-3 sm:min-h-[58px] sm:flex-row sm:items-center",
        tone.wrapper
      )}
    >
      <div className="flex items-start gap-3 sm:items-center">
        <span
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-md",
            tone.iconWrap
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-foreground">
            {item.title}
          </p>
          {"description" in item && item.description && (
            <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 pl-11 sm:pl-0">
        {"secondaryAction" in item && item.secondaryAction && (
          <button
            type="button"
            onClick={() => onClientAction(item.secondaryAction!.kind)}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {item.secondaryAction.label}
          </button>
        )}

        {"primaryHref" in item && item.primaryHref ? (
          <Link
            href={item.primaryHref}
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold transition-colors",
              tone.action
            )}
          >
            {item.primaryLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : "clientAction" in item && item.clientAction ? (
          <button
            type="button"
            onClick={() => onClientAction(item.clientAction!)}
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold transition-colors",
              tone.action
            )}
          >
            {item.primaryLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
