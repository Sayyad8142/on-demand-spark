import { useEffect, useRef } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { ownWorkerId } from "@/lib/ownWorker";
import { captureStartupScope, STARTUP_RECOVERY } from "@/lib/startupSession";
import { sendWorkerHeartbeat, type AvailabilityObservation } from "@/lib/workerHeartbeat";

const INTERVAL_MS = 30 * 60 * 1000; // 30 minutes — analytics-only ping

/**
 * Global worker heartbeat — runs whenever the worker is logged in,
 * regardless of online/offline status. Fires on:
 *  - mount (cold start / login)
 *  - foreground resume (native + web)
 *  - every 30 minutes while app is open
 *
 * The backend uses these beats to compute notification_health and to know
 * which workers are reachable for booking dispatch.
 */
export function useWorkerHeartbeat(userId: string | undefined | null, availability?: AvailabilityObservation) {
  const availabilityRef = useRef(availability);
  availabilityRef.current = availability;
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const firedOnceRef = useRef(false);

  useEffect(() => {
    if (!userId) return;
    const scope = captureStartupScope(userId);
    let foreground = document.visibilityState !== "hidden";
    let disposed = false, running = false, sent = false, lastBeat = -Infinity, failures = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const beat = async (reason: "open" | "login" | "foreground" | "interval", recovery = false) => {
      if (!foreground || navigator.onLine === false || disposed || !scope.current() || running || (recovery && sent) || Date.now() - lastBeat < 1_000) return;
      running = true; lastBeat = Date.now();
      try {
        const workerId = await ownWorkerId(userId);
        if (disposed || !scope.current() || !workerId) return;
        const ok = await sendWorkerHeartbeat(workerId, reason, availabilityRef.current, userId);
        if (disposed || !scope.current()) return;
        sent = ok;
        if (ok) { failures = 0; clearTimeout(retryTimer); }
        else throw new Error("Heartbeat unavailable");
      } catch {
        sent = false;
        if (!disposed && scope.current() && failures < 2) {
          const delay = [2_000, 5_000][failures++];
          retryTimer = setTimeout(() => { void beat(reason, true); }, delay);
        }
      } finally { running = false; }
    };

    // First beat — treated as "open" on cold start, "login" if mounted later.
    const reason = firedOnceRef.current ? "login" : "open";
    firedOnceRef.current = true;
    void beat(reason);

    intervalRef.current = setInterval(() => {
      void beat("interval");
    }, INTERVAL_MS);

    // Web visibility resume
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        foreground = true; failures = 0; void beat("foreground");
      } else { foreground = false; clearTimeout(retryTimer); }
    };
    document.addEventListener("visibilitychange", onVisible);
    const recover = (event: Event) => {
      if ((event as CustomEvent<{ userId?: string }>).detail?.userId !== userId) return;
      failures = 0; void beat("foreground", true);
    };
    window.addEventListener(STARTUP_RECOVERY, recover);

    // Native foreground resume
    // The listener handle arrives asynchronously; if the effect was already
    // cleaned up by then, remove it immediately so it never leaks.
    let nativeSub: { remove: () => Promise<void> | void } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener("appStateChange", ({ isActive }) => {
        foreground = isActive;
        if (!isActive) clearTimeout(retryTimer);
        if (isActive) { failures = 0; void beat("foreground"); }
      })
        .then((sub) => {
          if (disposed) void sub.remove();
          else nativeSub = sub;
        })
        .catch(() => { /* listener unavailable — interval + visibility still run */ });
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      clearTimeout(retryTimer);
      window.removeEventListener(STARTUP_RECOVERY, recover);
      document.removeEventListener("visibilitychange", onVisible);
      disposed = true;
      if (nativeSub) void nativeSub.remove();
      nativeSub = null;
    };
  }, [userId]);
}
