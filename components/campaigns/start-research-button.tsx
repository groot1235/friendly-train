"use client";

import * as React from "react";
import { Loader2, Play } from "lucide-react";
import { startResearchAction } from "@/app/(app)/campaigns/[id]/actions";
import { Button } from "@/components/ui/button";

export function StartResearchButton({
  campaignId,
  pendingCount,
}: {
  campaignId: string;
  pendingCount: number;
}) {
  const [isPending, startTransition] = React.useTransition();
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleClick = () => {
    setMessage(null);
    startTransition(async () => {
      const result = await startResearchAction(campaignId);
      if (!result.ok) {
        setMessage({ type: "error", text: result.error });
        return;
      }
      setMessage({
        type: "success",
        text: `Queued ${result.queuedCount} lead${result.queuedCount === 1 ? "" : "s"} for research.`,
      });
    });
  };

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      {pendingCount > 0 && (
        <Button
          type="button"
          variant={pendingCount > 0 ? "default" : "outline"}
          disabled={isPending || pendingCount === 0}
          onClick={handleClick}
        >
          {isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Queueing...
            </>
          ) : (
            <>
              <Play className="size-3.5" />
              Start research ({pendingCount})
            </>
          )}
        </Button>
      )}
      {message && (
        <p
          className={
            message.type === "error"
              ? "text-xs font-medium text-rose-700 dark:text-rose-300"
              : "text-xs font-medium text-emerald-700 dark:text-emerald-300"
          }
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
