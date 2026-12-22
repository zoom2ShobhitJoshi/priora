const SHORT_MS = 3_000;
const LONG_MS = 6_000;
const LONG_TEXT = 80;

/** Messages leave after 3 seconds, or 6 when there is more to read. */
export function messageMs(text: string): number {
  return text.length > LONG_TEXT ? LONG_MS : SHORT_MS;
}
