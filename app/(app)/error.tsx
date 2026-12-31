"use client";

import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto my-10 flex max-w-lg flex-col items-start gap-4 rounded-lg border border-red-200 dark:border-red-500/30 bg-background p-6"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-300" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Unable to load this page
          </h2>
          <p className="text-sm text-muted-foreground">
            Try loading the page again. If the problem continues, contact support.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => retry()}
        className="h-8 gap-1.5 border-border text-foreground hover:bg-muted"
      >
        <RotateCcw className="size-3.5" />
        Try again
      </Button>
    </div>
  );
}
