import { useEffect } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { isVerifiedAppOpen, shouldRecordVerifiedOpen } from "@/lib/reconnectReminder";
import { captureStartupScope, STARTUP_AUTH_RECOVERED } from "@/lib/startupSession";
import { boundedRead } from "@/lib/requestTimeout";
import { CONNECTIVITY_RETRY_DELAYS } from "@/lib/connectivityRegistration";

/** Genuine observed foreground time. Never falls back to a receipt-time-only legacy RPC. */
export function useVerifiedAppOpen(userId: string | undefined, isGuest = false) {
  useEffect(() => {
    if (!userId || isGuest) return;
    const scope = captureStartupScope(userId);
    const controller = new AbortController();
    scope.signal.addEventListener("abort", () => controller.abort(), { once: true });
    let disposed = false, inFlight = false, attempts = 0, unsupported = false;
    let lastRecorded: number | null = null;
    let pending: { observedAt: number; id: string } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current = () => !disposed && scope.current();
    const send = async () => {
      if (!current() || unsupported || !pending || inFlight || navigator.onLine === false) return;
      const held = pending;
      inFlight = true;
      try {
        const { data: { session } } = await boundedRead(() => supabase.auth.getSession(), controller.signal);
        if (!current() || session?.user?.id !== userId) return;
        const { data, error } = await boundedRead(signal => supabase.rpc('record_verified_app_open_observed' as never, {
          _observed_at: new Date(held.observedAt).toISOString(), _event_id: held.id,
        } as never).abortSignal(signal), controller.signal);
        if (!current()) return;
        // Function absent: production is not upgraded. Do not fabricate a fresh opening via legacy RPC.
        if (error?.code === 'PGRST202' || error?.code === '42883') { unsupported = true; return; }
        if (error || (data as { success?: boolean } | null)?.success !== true) throw new Error('Open not acknowledged');
        lastRecorded = held.observedAt;
        if (pending === held) pending = null;
        attempts = 0;
      } catch { /* finite retries below retain the exact observation and event ID */ }
      finally {
        inFlight = false;
        if (current() && !unsupported && pending && attempts < CONNECTIVITY_RETRY_DELAYS.length) {
          clearTimeout(timer);
          timer = setTimeout(() => void send(), CONNECTIVITY_RETRY_DELAYS[attempts++]);
        }
      }
    };
    const observe = async (source: 'cold_start' | 'app_state_active') => {
      let now = Date.now();
      if (!current() || !isVerifiedAppOpen({ appActive: true, documentVisible: document.visibilityState === 'visible', source })) return;
      // Cancel visible native reminders even when the backend is offline or not installed.
      if (Capacitor.isNativePlatform()) {
        const bridge = window.Capacitor?.Plugins?.AuthBridge;
        if (!bridge?.confirmForegroundOpen) return; // old native build cannot attest unlocked/focused visibility
        try {
          const result = await boundedRead(() => bridge.confirmForegroundOpen(), controller.signal) as { foreground?: boolean; observedAt?: number };
          if (!current() || result?.foreground !== true || !Number.isFinite(result.observedAt)) return;
          now = result.observedAt!;
        } catch { return; }
      }
      if (!shouldRecordVerifiedOpen(lastRecorded, now)) return;
      // Coalesce duplicate native + web resume events, but retain a newer genuine opening.
      if (!pending || now - pending.observedAt >= 1_000) pending = { observedAt: now, id: crypto.randomUUID() };
      attempts = 0;
      void send();
    };
    const recover = () => { if (!current() || !pending || document.visibilityState !== 'visible') return; attempts = 0; clearTimeout(timer); void send(); };
    const onVisible = () => { if (document.visibilityState === 'visible') observe('app_state_active'); };
    void observe('cold_start');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', recover);
    window.addEventListener(STARTUP_AUTH_RECOVERED, recover);
    let listener: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) observe('app_state_active');
    }).then(l => { if (!current()) void l.remove(); else listener = l; }).catch(() => {});
    return () => {
      disposed = true; controller.abort(); clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', recover); window.removeEventListener(STARTUP_AUTH_RECOVERED, recover);
      void listener?.remove();
    };
  }, [userId, isGuest]);
}
