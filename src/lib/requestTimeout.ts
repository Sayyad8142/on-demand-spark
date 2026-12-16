/** Live reads on Home give up after this long so a dead connection can never spin forever. */
export const LIVE_READ_TIMEOUT_MS = 6_000;

/**
 * Returns a signal that aborts when the caller's signal aborts or after `ms`.
 * Call `done()` when the request settles. `timedOut()` tells the two cases apart.
 */
export function timeoutSignal(parent: AbortSignal | undefined, ms = LIVE_READ_TIMEOUT_MS) {
  const controller = new AbortController();
  let expired = false;
  const onParent = () => controller.abort();
  if (parent?.aborted) controller.abort(); else parent?.addEventListener("abort", onParent, { once: true });
  const timer = setTimeout(() => { expired = true; controller.abort(); }, ms);
  return {
    signal: controller.signal,
    timedOut: () => expired,
    done: () => { clearTimeout(timer); parent?.removeEventListener("abort", onParent); },
  };
}

/**
 * The database client already retries a failed read with back-off inside the time limit,
 * so the query layer does not repeat the whole wait: after one limit the worker sees a
 * retry button, and reconnecting or reopening the app retries automatically.
 */
// Run the local offline check even when React Query would otherwise pause before queryFn.
export const LIVE_READ_RETRY = { retry: 0, networkMode: "always" } as const;

/** Known-offline phones skip the wait entirely; the reconnect event retries. */
export function assertOnline(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
}

/** Also bounds callers/bridges that do not honor AbortSignal; late answers are discarded. */
export async function boundedRead<T>(start: (signal: AbortSignal) => PromiseLike<T>, parent?: AbortSignal, ms = LIVE_READ_TIMEOUT_MS): Promise<T> {
  const t = timeoutSignal(parent, ms);
  let onAbort: () => void;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new Error(t.timedOut() ? "Read timed out" : "Read cancelled"));
    if (t.signal.aborted) onAbort(); else t.signal.addEventListener("abort", onAbort, { once: true });
  });
  try { return await Promise.race([Promise.resolve().then(() => start(t.signal)), aborted]); }
  finally { t.done(); t.signal.removeEventListener("abort", onAbort!); }
}
