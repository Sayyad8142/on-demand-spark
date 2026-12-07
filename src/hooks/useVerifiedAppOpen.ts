import { useEffect } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { isVerifiedAppOpen, shouldRecordVerifiedOpen } from "@/lib/reconnectReminder";

const MAX_OFFLINE_RETRIES = 3;

/**
 * Records a genuine foreground app open through the secure `record_verified_app_open` RPC
 * (server time, session-scoped, 10-minute server debounce). Only a cold start or a return to
 * the foreground with a visible screen counts — never heartbeats, FCM receipt, boot or token sync.
 * Never changes availability, bookings or dispatch.
 */
export function useVerifiedAppOpen(userId: string | undefined, isGuest = false) {
  useEffect(() => {
    if (!userId || isGuest) return;
    let cancelled = false;
    let lastRecorded: number | null = null;
    let pendingRetries = 0;
    let inFlight = false;

    const record = async (source: "cold_start" | "app_state_active") => {
      const visible = typeof document === "undefined" || document.visibilityState === "visible";
      if (!isVerifiedAppOpen({ appActive: true, documentVisible: visible, source })) return;
      if (inFlight || !shouldRecordVerifiedOpen(lastRecorded, Date.now())) return;
      inFlight = true;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (cancelled || session?.user?.id !== userId) return; // account changed mid-flight
        const { data, error } = await supabase.rpc("record_verified_app_open");
        if (cancelled) return;
        if (!error && (data as { success?: boolean } | null)?.success) {
          lastRecorded = Date.now();
          pendingRetries = 0;
        } else if (pendingRetries < MAX_OFFLINE_RETRIES) {
          pendingRetries++; // retried when the connection returns
        }
      } catch {
        if (pendingRetries < MAX_OFFLINE_RETRIES) pendingRetries++;
      } finally {
        inFlight = false;
      }
    };

    void record("cold_start");
    const onVisible = () => { if (document.visibilityState === "visible") void record("app_state_active"); };
    const onOnline = () => { if (pendingRetries > 0) void record("app_state_active"); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    let listener: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener("appStateChange", ({ isActive }) => { if (isActive) void record("app_state_active"); })
        .then((l) => { if (cancelled) void l.remove(); else listener = l; });
    }
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      void listener?.remove();
    };
  }, [userId, isGuest]);
}
