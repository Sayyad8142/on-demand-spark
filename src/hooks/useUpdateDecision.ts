import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { loadInstalledVersion } from "@/lib/installedVersion";
import { logAppHealth } from "@/lib/appHealthLog";
import { decideUpdate, makeSnooze, type SoftSnooze } from "@/lib/updateDecision";
import { criticalOperationCount, subscribeCriticalOperations } from "@/lib/criticalOperations";
import { confirmWorkerStoreAvailability } from "@/lib/workerStore";
import { createUpdateChecker, readPublicUpdateDecision, freshUpdateSnapshot, setUpdateSnapshot, UPDATE_CHECK_INTERVAL_MS, UPDATE_DECISION_MAX_AGE_MS, type UpdateSnapshot } from "@/lib/updateRuntime";

const SNOOZE_KEY = "worker_soft_update_snooze_v3";
function readSnooze(): SoftSnooze | null {
  try {
    const v = JSON.parse(localStorage.getItem(SNOOZE_KEY) || "null");
    return v && Number.isInteger(v.build) && Number.isFinite(v.until) ? v : null;
  } catch { return null; }
}

/** One Admin decision stream, independent of login; no permanent/cache-based mandatory lock. */
export function useUpdateDecision(
  activeBookingStatus: string | null | undefined,
  bookingAlertOpen = false,
  work: { bookingLoaded?: boolean; pathname?: string | null } = {},
) {
  const [result, setResult] = useState<UpdateSnapshot | null>(null);
  const [now, setNow] = useState(Date.now);
  const [snooze, setSnooze] = useState<SoftSnooze | null>(readSnooze);
  const operationCount = useSyncExternalStore(subscribeCriticalOperations, criticalOperationCount, () => 0);
  const criticalOperation = operationCount > 0;
  const checker = useRef(createUpdateChecker({ installed: () => loadInstalledVersion(true), read: readPublicUpdateDecision, available: confirmWorkerStoreAvailability }));
  const mounted = useRef(false);
  const refresh = useCallback(async () => {
    const next = await checker.current.check();
    if (!mounted.current || next === undefined) return;
    setUpdateSnapshot(next); setResult(next); setNow(Date.now());
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    const offline = () => { checker.current.cancel(); setUpdateSnapshot(null); setResult(null); };
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    const periodic = setInterval(visible, UPDATE_CHECK_INTERVAL_MS);
    let disposed = false;
    let remove: (() => void) | undefined;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void refresh();
      }).then(h => { if (disposed) void h.remove(); else remove = () => { void h.remove(); }; }).catch(() => {});
    }
    return () => {
      mounted.current = false; disposed = true; checker.current.cancel(); setUpdateSnapshot(null);
      clearInterval(periodic); remove?.();
      window.removeEventListener("online", refresh); window.removeEventListener("offline", offline); window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!result) return;
    const expiry = setTimeout(() => setNow(Date.now()), Math.max(0, result.checkedAt + UPDATE_DECISION_MAX_AGE_MS - Date.now()));
    return () => clearTimeout(expiry);
  }, [result]);

  const fresh = freshUpdateSnapshot(result, now);
  const answer = fresh?.answer ?? null;
  const mode = decideUpdate({
    answer: fresh?.storeAvailable ? answer : null, installedBuild: fresh?.build,
    activeBookingStatus, bookingAlertOpen, bookingLoaded: work.bookingLoaded, pathname: work.pathname, criticalOperation, snooze, now,
  });
  useEffect(() => {
    if (mode === "soft" || mode === "force") logAppHealth("update_prompt_shown", mode);
    else if (mode === "force_deferred") logAppHealth("update_deferred");
  }, [mode]);
  const later = useCallback(() => {
    if (!answer?.latestBuild) return;
    const next = makeSnooze(answer.latestBuild, Date.now());
    try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(next)); } catch {}
    setSnooze(next); logAppHealth("update_later");
  }, [answer]);
  return { mode, answer, installedBuild: fresh?.build ?? 0, later, refresh, operationCount };
}
