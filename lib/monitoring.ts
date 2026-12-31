import type { ErrorEvent } from "@sentry/nextjs";

// Allowlist diagnostic fields. Never transmit requests, breadcrumbs, variables or original exception messages.
export function sanitizeEvent(event: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    event_id: event.event_id,
    level: event.level,
    timestamp: event.timestamp,
    platform: event.platform,
    exception: {
      values: event.exception?.values?.map((e) => ({
        type: "Error",
        value: "Application error",
        stacktrace: {
          frames: e.stacktrace?.frames?.map((f) => ({
            filename: f.filename
              ?.split("?")[0]
              .split("/")
              .pop()
              ?.replace(/[^a-z0-9._-]/gi, ""),
            lineno: f.lineno,
            colno: f.colno,
            in_app: f.in_app,
          })),
        },
      })),
    },
  };
}
