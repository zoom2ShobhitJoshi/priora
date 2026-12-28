/** Tells the server when the page breaks, at most a few times for each visit. */
const MAX_REPORTS = 5;
let sent = 0;
const seen = new Set<string>();

export function reportError(error: unknown) {
  // One with a digest broke on the server, which has saved it already.
  if (!(error instanceof Error) || 'digest' in error || sent >= MAX_REPORTS) {
    return;
  }
  const key = `${error.name} ${error.message}`;
  // A lost connection is not a fault, and the page already says so.
  if (seen.has(key) || /fetch|network|load failed/i.test(error.message)) {
    return;
  }
  seen.add(key);
  sent += 1;
  fetch('/api/errors', {
    method: 'POST',
    keepalive: true,
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      name: error.name,
      message: error.message.slice(0, 200),
      place: window.location.pathname,
    }),
  }).catch(() => {});
}
