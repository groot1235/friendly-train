"use client";
import { manageBillingAction } from "@/app/(app)/settings/billing/actions";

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
  tiers?: boolean;
  starter?: boolean;
  planStatus: "trial" | "active" | "paused" | "canceled";
  admin: boolean;
  providerState: string | null;
  label: string;
  monthlyQuota: number;
  approvedCount: number;
  hasCustomerId: boolean;
  hasSubscriptionId: boolean;
  checkoutSuccess: boolean;
}

const PLAN_LABELS: Record<BillingPanelProps["planStatus"], string> = {
  trial: "Free trial",
  active: "Active",
  paused: "Paused",
  canceled: "Canceled",
};

const PLAN_BADGE_CLASSES: Record<BillingPanelProps["planStatus"], string> = {
  trial:
    "border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300",
  active:
    "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  paused: "border-border bg-muted text-muted-foreground",
  canceled:
    "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300",
};

export function BillingPanel({
  planStatus,
  admin,
  tiers,
  starter,
  providerState,
  label,
  monthlyQuota,
  approvedCount,
  hasCustomerId,
  hasSubscriptionId,
  checkoutSuccess,
}: BillingPanelProps) {
  const [busy, run] = React.useTransition();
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

  const handleCheckout = async (tier: "starter" | "pro" = "pro") => {
    setMessage(null);
    setIsCheckingOut(true);

    const result = await startCheckoutAction(tier);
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
            Checkout returned. Paid access starts after Dodo verifies payment.
          </p>
        </div>
      )}

      <Card className="border border-border bg-card ring-0">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="size-4 text-muted-foreground" />
              Workspace subscription
            </CardTitle>
            <CardDescription>
              {starter
                ? "Starter · $49/month · 250 approvals per cycle · 1 seat"
                : tiers
                  ? "Starter $49/month · 250 approvals · 1 seat. Pro $149/month · 1,000 approvals · 3 seats."
                  : "$149/month per workspace · 1,000 approved leads per billing cycle · maximum 3 team seats"}
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={cn("font-semibold", PLAN_BADGE_CLASSES[status])}
          >
            {status === "paused" && providerState && providerState !== "paused"
              ? providerState === "active"
                ? "Verification required"
                : providerState.replaceAll("_", " ")
              : PLAN_LABELS[status]}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5 pt-0">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground tabular-nums">
                {approvedCount} / {monthlyQuota.toLocaleString("en-US")}{" "}
                approvals used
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
              {status === "trial"
                ? Math.max(0, monthlyQuota - approvedCount) +
                  " of 50 lifetime free approvals remaining"
                : label}
              . Rejected and skipped drafts do not consume approvals. Changing a
              prior approval does not restore it.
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

        {!admin ? (
          <p className="px-4 text-xs">
            Workspace administrators manage billing.
          </p>
        ) : (
          <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 py-4">
            {status === "trial" || status === "canceled" ? (
              <>
                {tiers && (
                  <Button
                    disabled={isCheckingOut}
                    onClick={() => void handleCheckout("starter")}
                  >
                    Starter · $49/month
                  </Button>
                )}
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
                  ) : tiers ? (
                    "Pro · $149/month"
                  ) : (
                    "Upgrade for $149/month"
                  )}
                </Button>
              </>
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
                {hasSubscriptionId &&
                  (status === "active" || providerState === "paused") && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setCancelDialogOpen(true)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      Cancel subscription
                    </Button>
                  )}
              </div>
            )}

            {status === "canceled" && hasCustomerId && (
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
            {(
              [
                "refresh",
                ...(providerState === "paused"
                  ? ["resume" as const]
                  : providerState === "active"
                    ? ["pause" as const]
                    : []),
              ] as const
            ).map((action) => (
              <Button
                key={action}
                disabled={busy}
                variant="outline"
                onClick={() =>
                  run(async () => {
                    const result = await manageBillingAction(action);
                    setMessage(
                      result.ok
                        ? { type: "success", text: "Billing verified." }
                        : { type: "error", text: result.error },
                    );
                  })
                }
              >
                {action === "refresh"
                  ? "Refresh billing"
                  : action === "pause"
                    ? "Pause subscription"
                    : "Resume subscription"}
              </Button>
            ))}
          </CardFooter>
        )}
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
              Keep subscription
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
