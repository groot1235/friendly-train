"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { startResearchAction } from "@/app/(app)/campaigns/[id]/actions";
import type { getCampaignResearchSummary } from "@/db/queries/leads";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

type Summary = Awaited<ReturnType<typeof getCampaignResearchSummary>>;

// This tab remembers a confirmed dispatch across navigation. Only the database
// advances the counters. A retry may still show the previous terminal snapshot.
const live = new Map<string, string>();
function remember(key: string, value: string) {
  if (value) live.set(key, value);
  else live.delete(key);
  try {
    sessionStorage.setItem("unscrib-refresh-dashboard", "1");
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* Private browsing may block storage. */
  }
  window.dispatchEvent(new Event("unscrib-research"));
}
function read(key: string) {
  try {
    return live.get(key) ?? sessionStorage.getItem(key);
  } catch {
    return live.get(key) ?? null;
  }
}
function subscribe(listener: () => void) {
  window.addEventListener("unscrib-research", listener);
  return () => window.removeEventListener("unscrib-research", listener);
}

export function StartResearchButton({
  campaignId,
  summary,
  dispatchId,
  stale = false,
  running,
}: {
  campaignId: string;
  summary: Summary;
  dispatchId?: string | null;
  stale?: boolean;
  running: boolean;
}) {
  const router = useRouter();
  const id = "research-" + campaignId;
  const {
    pending,
    researching,
    readyForReview,
    noSource,
    failed,
    blocked,
    retryableCount,
    totalApiCostCents,
  } = summary;
  const ready = readyForReview + noSource;
  const snapshot = [
    pending,
    researching,
    readyForReview,
    noSource,
    failed,
    blocked,
    totalApiCostCents,
    dispatchId,
  ].join("/");
  const baseline = React.useSyncExternalStore(
    subscribe,
    () => read(id),
    () => null,
  );
  const [error, setError] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const lock = React.useRef(false);

  const [stalledAt, setStalledAt] = React.useState("");
  const progressKey = snapshot;
  const stalled = stalledAt === progressKey;
  const [refreshing, transition] = React.useTransition();
  const refresh = React.useCallback(
    () => transition(() => router.refresh()),
    [router],
  );
  const complete = !pending && !researching && ready + failed > 0;
  // Session state can bridge the dispatch round trip, never override a fresh DB result.
  const waiting = !!baseline && baseline === snapshot && !stalled;
  const active = !stale && (running || researching > 0 || waiting);
  const eligible = retryableCount + (stale ? researching : 0);
  const notified = React.useRef(false);

  React.useEffect(() => {
    if (active && !baseline && !read(id)) {
      remember(id, snapshot);
    }
    if (baseline && !active && (!complete || baseline === snapshot)) {
      remember(id, "");
      return;
    }
    if (!baseline || !complete || active || notified.current || !read(id))
      return;
    notified.current = true;
    remember(id, "");

    const title = blocked
      ? "Research limit reached"
      : failed
        ? ready
          ? "Research partially complete"
          : "Research failed"
        : "Research complete";
    const description = failed
      ? ready +
        " drafts ready. " +
        failed +
        " need attention. " +
        (blocked ? blocked + " blocked by limits." : "")
      : readyForReview +
        " source-backed and " +
        noSource +
        " relevance-based drafts ready for review.";
    toast.add({
      id,
      title,
      description,
      type: failed ? (ready || blocked ? "warning" : "error") : "success",
      timeout: 7000,
      actionProps: ready
        ? {
            children: "Open review queue",
            onClick: () => router.push("/campaigns/" + campaignId + "/review"),
          }
        : undefined,
    });
  }, [
    active,
    baseline,
    blocked,
    campaignId,
    complete,
    failed,
    id,
    noSource,
    ready,
    readyForReview,
    router,
    snapshot,
  ]);

  React.useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setStalledAt(progressKey), 120000);
    return () => clearTimeout(timer);
  }, [active, progressKey]);
  React.useEffect(() => {
    if (!active || stalled || refreshing) return;
    let inFlight = false;
    const check = () => {
      if (!document.hidden && !inFlight) {
        inFlight = true;
        refresh();
      }
    };
    const timer = setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [active, refresh, refreshing, stalled, snapshot]);
  React.useEffect(() => {
    if (stalled && active) {
      const timer = setTimeout(() => {
        if (!document.hidden) refresh();
      }, 490000);
      return () => clearTimeout(timer);
    }
  }, [active, stalled, refresh]);

  async function submit() {
    if (lock.current || active || !eligible) return;
    lock.current = true;
    setStalledAt("");
    notified.current = false;
    setSending(true);
    setError("");
    toast.add({
      id,
      type: "loading",
      title: "Queueing research…",
      timeout: 0,
      description: undefined,
      actionProps: undefined,
    });
    try {
      const result = await startResearchAction(campaignId).catch(() => ({
        ok: false as const,
        error:
          "Research request could not be confirmed. Check progress before retrying.",
      }));
      if (!result.ok && "kind" in result && result.kind === "uncertain") {
        remember(id, snapshot);
        toast.add({
          id,
          type: "info",
          title: "Checking queue status",
          description: result.error,
          timeout: 5000,
        });
      } else if (!result.ok) {
        const limit = "kind" in result && result.kind === "limit";
        setError(result.error);
        toast.add({
          id,
          type: limit ? "warning" : "error",
          title: limit ? "Research limit reached" : "Research unavailable",
          description: result.error,
          timeout: 6500,
        });
      } else if (result.queuedCount) {
        remember(id, snapshot);

        toast.add({
          id,
          type: "info",
          title: "Research queued",
          description:
            result.queuedCount +
            (result.queuedCount === 1 ? " lead is" : " leads are") +
            " waiting for research. You can continue working.",
          timeout: 5000,
        });
      } else {
        toast.close(id);
      }
      refresh();
    } finally {
      lock.current = false;
      setSending(false);
    }
  }
  if (!active && !sending && !eligible) return null;
  return (
    <div className="flex max-w-full flex-col gap-1.5 sm:items-end">
      <Button
        type="button"
        disabled={sending || active}
        onClick={submit}
        variant={active ? "outline" : "default"}
        className="w-[14rem] max-w-full"
        aria-busy={sending || active}
      >
        {sending || active ? (
          <Loader2 aria-hidden className="size-3.5 motion-safe:animate-spin" />
        ) : (
          <Play aria-hidden className="size-3.5" />
        )}
        <span aria-live="polite">
          {sending
            ? "Queueing research…"
            : active
              ? researching || (running && ready > 0)
                ? "Research in progress"
                : "Waiting for research to start…"
              : (stale
                  ? "Resume research"
                  : pending
                    ? "Start research"
                    : "Retry failed leads") +
                " (" +
                eligible +
                ")"}
        </span>
      </Button>
      {active && stalled && (
        <p role="status" className="max-w-xs text-xs text-muted-foreground">
          Research is taking longer than expected. We’ll keep your existing
          progress.{" "}
          <button
            type="button"
            disabled={refreshing}
            className="underline"
            onClick={() => {
              refresh();
            }}
          >
            Check progress
          </button>
        </p>
      )}
      {error && !active && (
        <p role="alert" className="max-w-xs text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
