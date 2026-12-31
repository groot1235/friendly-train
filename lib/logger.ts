type LogLevel = "info" | "warn" | "error";

type LogMeta = Record<string, string | number | boolean | null>;

/**
 * Emit a single-line structured JSON log.
 * Never pass raw API keys, webhook signatures, email addresses, or draft body text.
 */
export function logEvent(
  level: LogLevel,
  event: string,
  meta?: LogMeta
): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  });

  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}
