"use client";

import * as React from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  React.useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4 font-sans text-foreground antialiased">
        <div className="max-w-md rounded-xl border border-border bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            An unexpected error occurred. Your workspace data, leads, drafts,
            and source URLs are safe.
          </p>
          {error.digest && (
            <p className="mt-2 font-mono text-xs text-slate-500">
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => retry()}
            className="mt-5 inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
