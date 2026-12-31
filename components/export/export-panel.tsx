"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { cn } from "cn";
import {
  listSmartleadCampaignsAction,
  pushApprovedLeadsAction,
} from "@/app/(app)/campaigns/[id]/export/actions";
import type { SmartleadCampaign } from "@/lib/smartlead";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

interface ExportPanelProps {
  campaignId: string;
  smartleadConnected: boolean;
  totalRows: number;
  uncertain: number;
  approvedCount: number;
  pushedCount: number;
  unpushedApprovedCount: number;
  initialSmartleadCampaignId: string | null;
}

export function ExportPanel({
  campaignId,
  smartleadConnected,
  totalRows,
  uncertain,
  approvedCount,
  pushedCount,
  unpushedApprovedCount,
  initialSmartleadCampaignId,
}: ExportPanelProps) {
  const [smartleadCampaigns, setSmartleadCampaigns] = React.useState<
    SmartleadCampaign[]
  >([]);
  const [selectedCampaignId, setSelectedCampaignId] = React.useState(
    initialSmartleadCampaignId ?? "",
  );
  const [loadingCampaigns, setLoadingCampaigns] =
    React.useState(smartleadConnected);
  const [isPushing, setIsPushing] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSmartleadCampaigns = React.useCallback(async () => {
    setLoadingCampaigns(true);
    setMessage(null);
    const result = await listSmartleadCampaignsAction();
    setLoadingCampaigns(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    setSmartleadCampaigns(result.campaigns);
    setSelectedCampaignId((prev) =>
      prev || result.campaigns.length === 0
        ? prev
        : String(result.campaigns[0].id),
    );
  }, []);

  React.useEffect(() => {
    if (!smartleadConnected) return;

    let cancelled = false;
    void listSmartleadCampaignsAction().then((result) => {
      if (cancelled) return;
      setLoadingCampaigns(false);

      if (!result.ok) {
        setMessage({ type: "error", text: result.error });
        return;
      }

      setSmartleadCampaigns(result.campaigns);
      setSelectedCampaignId((prev) =>
        prev || result.campaigns.length === 0
          ? prev
          : String(result.campaigns[0].id),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [smartleadConnected]);

  const handlePush = async () => {
    if (!selectedCampaignId) {
      setMessage({
        type: "error",
        text: "Select a destination Smartlead campaign.",
      });
      return;
    }

    setIsPushing(true);
    setMessage(null);

    const result = await pushApprovedLeadsAction({
      campaignId,
      smartleadCampaignId: selectedCampaignId,
    });

    setIsPushing(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    const parts = [
      `Pushed ${result.pushedCount} approved lead${result.pushedCount === 1 ? "" : "s"} to Smartlead.`,
    ];
    if (result.skippedCount > 0) {
      parts.push(`${result.skippedCount} skipped by Smartlead safety lists.`);
    }
    if (result.failedBatches > 0) {
      parts.push(
        `${result.failedBatches} batch${result.failedBatches === 1 ? "" : "es"} unconfirmed. Check Smartlead before contacting support.`,
      );
    }

    setMessage({ type: "success", text: parts.join(" ") });
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Card 1: Always-Open CSV Export */}
      <Card className="flex flex-col border border-border bg-card ring-0">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Download className="size-4 text-muted-foreground" />
              Download CSV
            </CardTitle>
            <Badge
              variant="outline"
              className="border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
            >
              Always unlocked
            </Badge>
          </div>
          <CardDescription>
            Exports all leads, drafts, statuses, and source URLs — unlocked
            forever, even after canceling.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex-1 space-y-2 text-sm text-muted-foreground">
          <p className="tabular-nums">
            Includes all{" "}
            <strong className="text-foreground">{totalRows}</strong> lead
            {totalRows === 1 ? "" : "s"} (kept &amp; dropped), all 4 email
            touches, verified claims, source snippets, and public URLs.
          </p>
        </CardContent>

        <CardFooter className="border-t border-border bg-muted/40 py-4">
          <a
            href={`/api/campaigns/${campaignId}/export`}
            className={cn(
              buttonVariants({ variant: "default" }),
              "w-full justify-center",
            )}
          >
            <Download className="size-4" />
            Download CSV ({totalRows} rows)
          </a>
        </CardFooter>
      </Card>

      {/* Card 2: Push to Smartlead */}
      <Card className="flex flex-col justify-between border border-border bg-card ring-0">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Send className="size-4 text-muted-foreground" />
              Push Approved to Smartlead
            </CardTitle>
            <Badge
              variant="outline"
              className={cn(
                smartleadConnected
                  ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {smartleadConnected ? "Connected" : "Not connected"}
            </Badge>
          </div>
          <CardDescription>
            Choose a paused or draft campaign. Each click uploads up to 10
            approved leads. Rejected and unreviewed leads are never sent.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-neutral-50 p-3 text-center">
            <div>
              <p className="text-lg font-bold text-foreground tabular-nums">
                {approvedCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Approved</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {unpushedApprovedCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Ready to push</p>
            </div>
            <div>
              <p className="text-lg font-bold text-muted-foreground tabular-nums">
                {pushedCount}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Already pushed
              </p>
            </div>
          </div>

          {!smartleadConnected ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              Connect your Smartlead API key to push approved rows directly into
              a campaign.{" "}
              <Link
                href="/settings/integrations"
                className="font-medium text-foreground underline underline-offset-4"
              >
                Open integrations
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="smartlead-campaign-select">
                  Destination Smartlead campaign
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={loadingCampaigns}
                  onClick={() => void loadSmartleadCampaigns()}
                >
                  <RefreshCw
                    className={cn("size-3", loadingCampaigns && "animate-spin")}
                  />
                  Refresh
                </Button>
              </div>
              <NativeSelect
                id="smartlead-campaign-select"
                className="w-full"
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                disabled={loadingCampaigns || smartleadCampaigns.length === 0}
              >
                {smartleadCampaigns.length === 0 ? (
                  <NativeSelectOption value="">
                    {loadingCampaigns
                      ? "Loading Smartlead campaigns..."
                      : "No paused or draft campaigns found"}
                  </NativeSelectOption>
                ) : (
                  smartleadCampaigns.map((c) => (
                    <NativeSelectOption key={c.id} value={String(c.id)}>
                      {c.name} ({c.status})
                    </NativeSelectOption>
                  ))
                )}
              </NativeSelect>
            </div>
          )}

          {message && (
            <p
              className={cn(
                "flex items-start gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium",
                message.type === "error"
                  ? "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300"
                  : "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
              )}
            >
              {message.type === "success" && (
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
              )}
              <span>{message.text}</span>
            </p>
          )}
        </CardContent>

        <CardFooter className="flex-col items-stretch gap-2 border-t border-border bg-muted/40 py-4">
          {uncertain > 0 && (
            <p className="text-xs">
              {uncertain} skipped or unconfirmed. Check Smartlead with support
              before retrying.
            </p>
          )}
          {unpushedApprovedCount > 0 && (
            <Button
              type="button"
              disabled={
                !smartleadConnected ||
                !selectedCampaignId ||
                unpushedApprovedCount === 0 ||
                isPushing
              }
              onClick={() => void handlePush()}
              className="w-full justify-center"
            >
              {isPushing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Pushing...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  {unpushedApprovedCount === 0
                    ? "No approved leads to push"
                    : `Push ${Math.min(10, unpushedApprovedCount)} approved lead${unpushedApprovedCount === 1 ? "" : "s"}`}
                </>
              )}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
