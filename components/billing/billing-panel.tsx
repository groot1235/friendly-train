"use client";

import * as React from "react";
import { CheckCircle2, CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { cn } from "cn";
import {
  cancelSubscriptionAction,
  openBillingPortalAction,
  startCheckoutAction,
} from "@/app/(app)/settings/billing/actions";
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BillingPanelProps {
  planStatus: "trial" | "active" | "paused" | "canceled";
  monthlyQuota: number;
  approvedCount: number;
  hasCustomerId: boolean;
  hasSubscriptionId: boolean;
  checkoutSuccess: boolean;
}

const PLAN_LABELS: Record<BillingPanelProps["planStatus"], string> = {
  trial: "Free Trial",
  active: "Active · $149/mo",
  paused: "Paused",
  canceled: "Canceled",
};

const PLAN_BADGE_CLASSES: Record<BillingPanelProps["planStatus"], string> = {
  trial: "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
  active: "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  paused: "border-border bg-muted text-muted-foreground",
  canceled: "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300",
};

export function BillingPanel({
  planStatus,
  monthlyQuota,
  approvedCount,
  hasCustomerId,
  hasSubscriptionId,
  checkoutSuccess,
}: BillingPanelProps) {
  const status = planStatus;
  const [isCheckingOut, setIsCheckingOut] = React.useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = React.useState(false);
  const [isCanceling, setIsCanceling] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const progressPct =
    monthlyQuota > 0
      ? Math.min(100, Math.round((approvedCount / monthlyQuota) * 100))
      : 0;

  const handleCheckout = async () => {
    setMessage(null);
    setIsCheckingOut(true);

    const result = await startCheckoutAction();
    if (!result.ok) {
      setIsCheckingOut(false);
      setMessage({ type: "error", text: result.error });
      return;
    }

    window.location.href = result.checkoutUrl;
  };

  const handlePortal = async () => {
    setMessage(null);
    setIsOpeningPortal(true);

    const result = await openBillingPortalAction();
    setIsOpeningPortal(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    window.location.href = result.portalUrl;
  };

  const handleCancelConfirm = async () => {
    setMessage(null);
    setIsCanceling(true);

    const result = await cancelSubscriptionAction();
    setIsCanceling(false);
    setCancelDialogOpen(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    setMessage({
      type: "success",
      text: "Cancellation scheduled for the end of your billing period. You keep paid access until then, your data stays safe, and CSV export remains unlocked forever.",
    });
  };

  return (
    <div className="space-y-5">
      {checkoutSuccess && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/15 px-4 py-3 text-sm text-emerald-950 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
          <p>
            Checkout completed! Your workspace plan updates to{" "}
            <strong>Active · $149/mo</strong> automatically as soon as the Dodo
            Payments webhook arrives (usually a few seconds — refresh if
            needed).
          </p>
        </div>
      )}

      <Card className="border border-border bg-card ring-0">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="size-4 text-muted-foreground" />
              Workspace Subscription
            </CardTitle>
            <CardDescription>
              $149/month flat · up to 1,000 approved leads/month · 3 team seats
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={cn("font-semibold", PLAN_BADGE_CLASSES[status])}
          >
            {PLAN_LABELS[status]}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5 pt-0">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground tabular-nums">
                {approvedCount} / {monthlyQuota} leads used
              </span>
              <span className="font-mono text-muted-foreground tabular-nums">
                {progressPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  progressPct >= 100 ? "bg-rose-600" : "bg-emerald-600",
                )}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Rejected drafts do not count toward your monthly quota.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-neutral-50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Your leads, drafts, and source URLs are never deleted when you pause
            or cancel. CSV export stays unlocked forever.
          </div>

          {message && (
            <p
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                message.type === "error"
                  ? "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300"
                  : "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
              )}
            >
              {message.text}
            </p>
          )}
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 py-4">
          {status !== "active" ? (
            <Button
              type="button"
              disabled={isCheckingOut}
              onClick={() => void handleCheckout()}
            >
              {isCheckingOut ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Redirecting to checkout...
                </>
              ) : (
                "Upgrade to $149/mo Flat"
              )}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {hasCustomerId && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isOpeningPortal}
                  onClick={() => void handlePortal()}
                >
                  {isOpeningPortal ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Opening...
                    </>
                  ) : (
                    <>
                      Manage Billing
                      <ExternalLink className="size-3.5" />
                    </>
                  )}
                </Button>
              )}
              {hasSubscriptionId && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setCancelDialogOpen(true)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  Cancel Subscription
                </Button>
              )}
            </div>
          )}

          {status !== "active" && hasCustomerId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isOpeningPortal}
              onClick={() => void handlePortal()}
            >
              Manage Billing
              <ExternalLink className="size-3.5" />
            </Button>
          )}
        </CardFooter>
      </Card>

      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel your subscription?</AlertDialogTitle>
            <AlertDialogDescription>
              Your subscription will stop renewing at the end of the current
              billing cycle. Your workspace, campaigns, leads, drafts, and
              source URLs will <strong>never</strong> be deleted, and CSV export
              stays unlocked forever.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCanceling}>
              Keep Subscription
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isCanceling}
              onClick={() => void handleCancelConfirm()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {isCanceling ? "Canceling..." : "Confirm Cancel"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
