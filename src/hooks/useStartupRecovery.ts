import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { captureStartupScope, STARTUP_AUTH_RECOVERED, STARTUP_RECOVERY } from "@/lib/startupSession";

const watched = new Set(["worker-profile", "active-worker-id", "active-booking", "worker-operational-state"]);
const shared = new WeakMap<QueryClient, Map<string, { count: number; stop: () => void }>>();
export const STARTUP_RETRY_DELAYS = [2_000, 5_000] as const;

/** One recovery listener set per account/client; two finite retries, never a poller. */
function listen(client: QueryClient, userId: string): () => void {
  const scope = captureStartupScope(userId);
  const attempts = new Map<string, number>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let disposed = false, lastWake = -Infinity;
  const current = () => !disposed && scope.current();
  const announce = () => window.dispatchEvent(new CustomEvent(STARTUP_RECOVERY, { detail: { userId } }));
  const wake = (event?: Event) => {
    const owner = (event as CustomEvent<{ userId?: string }> | undefined)?.detail?.userId;
    if (!current() || (owner && owner !== userId) || navigator.onLine === false || document.visibilityState === "hidden") return;
    if (Date.now() - lastWake < 1_000) return;
    lastWake = Date.now();
    attempts.clear(); timers.forEach(clearTimeout); timers.clear();
    announce();
    for (const prefix of watched) {
      if (prefix === "active-worker-id") {
        const state = client.getQueryState([prefix, userId]);
        if (state?.data && state.status !== "error") continue;
      }
      void client.invalidateQueries({ queryKey: [prefix, userId] }, { cancelRefetch: false });
    }
  };
  const unsubscribe = client.getQueryCache().subscribe(({ query }) => {
    if (!query || !current() || !watched.has(String(query.queryKey[0])) || query.queryKey[1] !== userId) return;
    const key = query.queryHash;
    if (query.state.status === "success") { attempts.delete(key); if (timers.has(key)) clearTimeout(timers.get(key)); timers.delete(key); return; }
    if (query.state.status !== "error" || query.state.fetchStatus !== "idle" || timers.has(key)) return;
    const attempt = attempts.get(key) ?? 0;
    if (attempt >= STARTUP_RETRY_DELAYS.length) return;
    attempts.set(key, attempt + 1);
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      if (!current() || navigator.onLine === false || document.visibilityState === "hidden") return;
      announce();
      void client.invalidateQueries({ queryKey: query.queryKey, exact: true }, { cancelRefetch: false });
    }, STARTUP_RETRY_DELAYS[attempt]));
  });
  window.addEventListener("online", wake);
  window.addEventListener(STARTUP_AUTH_RECOVERED, wake);
  const visible = () => { if (document.visibilityState === "visible") wake(); };
  document.addEventListener("visibilitychange", visible);
  let native: { remove: () => Promise<void> } | undefined;
  if (Capacitor.isNativePlatform()) void App.addListener("resume", () => wake()).then(h => {
    if (disposed) void h.remove(); else native = h;
  }).catch(() => {});
  return () => {
    disposed = true; unsubscribe(); timers.forEach(clearTimeout);
    window.removeEventListener("online", wake); window.removeEventListener(STARTUP_AUTH_RECOVERED, wake);
    document.removeEventListener("visibilitychange", visible); void native?.remove();
  };
}

export function useStartupRecovery(userId: string | undefined): void {
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const accounts = shared.get(client) ?? new Map(); shared.set(client, accounts);
    let entry = accounts.get(userId);
    if (!entry) { entry = { count: 0, stop: listen(client, userId) }; accounts.set(userId, entry); }
    entry.count += 1;
    const held = entry;
    return () => { if (--held.count === 0) { held.stop(); accounts.delete(userId); } };
  }, [client, userId]);
}