import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '@/integrations/supabase/client';
import { clearPendingNativeFcmToken, getCurrentNativeFcmToken, syncTokenToBackend, waitForNativeFcmToken } from '@/lib/pushToken';
import { captureStartupScope, STARTUP_AUTH_RECOVERED } from '@/lib/startupSession';
import { boundedRead } from '@/lib/requestTimeout';
import { CONNECTIVITY_RETRY_DELAYS } from '@/lib/connectivityRegistration';

/** Event-driven current-token verification; no polling, permission prompt or token deletion. */
export function useFCMTokenSync(userId: string | undefined) {
  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform()) return;
    const scope = captureStartupScope(userId), controller = new AbortController();
    let disposed = false, inFlight = false, rerun = false, attempts = 0, lastWake = -Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRotation: string | undefined;
    const handles: { remove: () => Promise<void> }[] = [];
    const current = () => !disposed && scope.current();
    const sync = async () => {
      if (!current() || navigator.onLine === false) return;
      if (inFlight) { rerun = true; return; }
      inFlight = true;
      let success = false;
      try {
        // Preserve native account association without waiting for worker-profile settlement.
        const bridge = window.Capacitor?.Plugins?.AuthBridge;
        if (bridge?.saveUserId) {
          const { data: { session } } = await boundedRead(() => supabase.auth.getSession(), controller.signal);
          if (!current() || session?.user?.id !== userId) return;
          await boundedRead(() => bridge.saveUserId({ userId }), controller.signal);
          if (!current()) return;
        }
        // Firebase getToken returns the current registration; it does not delete/regenerate it.
        let token = await boundedRead(() => getCurrentNativeFcmToken(), controller.signal);
        if (!token && current()) token = await boundedRead(() => waitForNativeFcmToken({ reason: 'foreground-recovery', timeoutMs: 5_000 }), controller.signal);
        if (!current() || !token) return;
        success = await syncTokenToBackend(token, userId, 'foreground-connectivity');
        if (!current()) return;
        if (success) { attempts = 0; await clearPendingNativeFcmToken(token); }
      } catch { /* finite retry burst */ }
      finally {
        inFlight = false;
        if (current() && (rerun || (!success && attempts < CONNECTIVITY_RETRY_DELAYS.length))) {
          const delay = rerun ? 0 : CONNECTIVITY_RETRY_DELAYS[attempts++];
          rerun = false; clearTimeout(timer); timer = setTimeout(() => void sync(), delay);
        }
      }
    };
    const wake = () => {
      if (!current() || document.visibilityState !== 'visible' || Date.now() - lastWake < 1_000) return;
      lastWake = Date.now(); attempts = 0; clearTimeout(timer); void sync();
    };
    const rotation = (event?: { value?: string }) => {
      if (event?.value && event.value === lastRotation) return;
      lastRotation = event?.value;
      if (current()) { attempts = 0; void sync(); }
    };
    // Delay noncritical work behind the initial booking paint (existing 500ms delay retained).
    timer = setTimeout(wake, 500);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake); window.addEventListener(STARTUP_AUTH_RECOVERED, wake);
    const keep = (h: { remove: () => Promise<void> }) => { if (!current()) void h.remove(); else handles.push(h); };
    void PushNotifications.addListener('registration', rotation).then(keep).catch(() => {});
    void App.addListener('resume', wake).then(keep).catch(() => {});
    return () => {
      disposed = true; controller.abort(); clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake); window.removeEventListener(STARTUP_AUTH_RECOVERED, wake);
      handles.forEach(h => void h.remove());
    };
  }, [userId]);
}
