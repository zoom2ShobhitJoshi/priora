/** Catches reminders set on another device, and a missed wake-up. */
export const FALLBACK_MS = 5 * 60_000;
/** After a failed check, for example without a connection. */
export const RETRY_MS = 30_000;
/** Lands just after the reminder is due, not just before. */
const MARGIN_MS = 250;

/** How long to wait before asking the server for due reminders again. */
export function nextCheckMs(nextInMs: number | null): number {
  if (nextInMs === null) {
    return FALLBACK_MS;
  }
  return Math.min(Math.max(nextInMs, 0) + MARGIN_MS, FALLBACK_MS);
}
