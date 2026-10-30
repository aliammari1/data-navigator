const WINDOW_MS = 60_000;
const MAX_FAILURES = 40;

let windowStart = Date.now();
let failureCount = 0;

/** Reset on hub stop/start so each session gets a fresh budget. */
export function resetCollabAuthRateLimit(): void {
  windowStart = Date.now();
  failureCount = 0;
}

export function collabAuthRateLimitExceeded(): boolean {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    failureCount = 0;
  }
  return failureCount >= MAX_FAILURES;
}

export function recordCollabAuthFailure(): void {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    failureCount = 0;
  }
  failureCount += 1;
}
