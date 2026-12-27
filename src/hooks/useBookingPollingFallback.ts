/**
 * Polling backup for booking alerts.
 *
 * The Worker App can't rely solely on FCM — pushes get throttled by OEM
 * battery savers, the device may be offline, or the realtime channel may
 * have silently disconnected. This hook polls the server-side
 * `get-pending-worker-bookings` endpoint and routes any active request
 * through the same coordinator FCM/realtime use, so the user sees one
 * unified alert.
 *
 * Cadence (user-confirmed):
 *   - on app open
 *   - on app resume (visibilitychange / Capacitor appStateChange)
 *   - every 10s while worker is online + foregrounded
 *   - every 30s while worker is online + app is backgrounded but alive
 */

import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { supabase } from "@/integrations/supabase/client";
import { processIncomingBooking } from "@/services/bookingAlertCoordinator";
import { canShowWorkerBookingOffer, logScheduledOfferDecision } from "@/lib/scheduledBookingGuards";
import { isFreshOffer, OFFERS_RESYNC_EVENT } from "@/lib/offerFreshness";
import { reportMissedBooking } from "@/lib/missedBookingDiagnostics";

const POLL_FOREGROUND_MS = 10_000;
const POLL_BACKGROUND_MS = 30_000;
// Recovery after this age is an observation, not proof of FCM/realtime failure.
const MISSED_BOOKING_THRESHOLD_MS = 45 * 1000;

interface PendingItem {
  booking_request_id: string;
  offer_generation?: number;
  booking_id: string;
  status: string;
  timeout_at: string;
  offered_at?: string | null;
  recovered?: boolean;
  booking: {
    id: string;
    service_type: string | null;
    community: string | null;
    cust_name: string | null;
    flat_no: string | null;
    price_inr: number | null;
    booking_type?: string | null;
    scheduled_date?: string | null;
    scheduled_time?: string | null;
    prealert_sent?: boolean | null;
  };
}

export function useBookingPollingFallback(workerId: string | undefined | null, isOnline: boolean) {
  const intervalRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const isForegroundRef = useRef(true);
  const reportedMissedRef = useRef(new Set<string>());

  useEffect(() => {
    if (!workerId || !isOnline) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    const pollOnce = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const { data, error } = await supabase.functions.invoke("get-pending-worker-bookings", {
          body: {},
        });
        if (error) {
          console.warn("[Polling] get-pending-worker-bookings error:", error.message);
          return;
        }
        const items: PendingItem[] = (data as { pending?: PendingItem[] } | null)?.pending ?? [];
        if (!items.length) return;

        console.log(`[Polling] Found ${items.length} pending booking(s) via fallback`);
        for (const item of items) {
          // Never show expired or server-recovered (timed-out) offers as new.
          if (item.recovered === true || !["pending", "sent", "queued"].includes(item.status)) {
            console.log("[Polling] Skipping expired/recovered offer", item.booking_id);
            continue;
          }
          const offerLogInput = { ...item.booking, request_status: item.status };
          if (!canShowWorkerBookingOffer(offerLogInput)) {
            logScheduledOfferDecision(offerLogInput, "poll", false);
            console.log("[Polling] Scheduled request hidden until prealert_sent=true", item.booking.id);
            continue;
          }

          logScheduledOfferDecision(offerLogInput, "poll", true);
          // Missed-delivery diagnostics (moved here from the old heartbeat
          // poller): if the backup poll is the first to find an offer that is
          // already old, record recovery without attributing a delivery failure.
          const offeredMs = item.offered_at ? Date.parse(item.offered_at) : 0;
          const ageMs = offeredMs ? Date.now() - offeredMs : 0;
          if (offeredMs && ageMs > MISSED_BOOKING_THRESHOLD_MS && !reportedMissedRef.current.has(`${item.booking_request_id}:${item.offer_generation ?? item.timeout_at}`)) {
            reportedMissedRef.current.add(`${item.booking_request_id}:${item.offer_generation ?? item.timeout_at}`);
            if (reportedMissedRef.current.size > 200) reportedMissedRef.current.delete(reportedMissedRef.current.values().next().value);
            void reportMissedBooking({
              workerId,
              bookingId: item.booking.id,
              bookingRequestId: item.booking_request_id,
              reason: "heartbeat_recovered_stale_pending",
              offerGeneration: item.offer_generation,
              isOnlineToggle: true,
              extra: { request_age_ms: ageMs, source: "poll", offer_deadline: item.timeout_at, delivery_verdict: "unverified" },
            });
          }
          await processIncomingBooking({
            bookingId: item.booking.id,
            bookingRequestId: item.booking_request_id,
            diagnosticOfferGeneration: item.offer_generation,
            custName: item.booking.cust_name || "Customer",
            community: item.booking.community || "",
            serviceType: item.booking.service_type || "",
            flatNo: item.booking.flat_no || "",
            priceInr: item.booking.price_inr ?? 0,
            bookingType: item.booking.booking_type ?? undefined,
            scheduledDate: item.booking.scheduled_date ?? undefined,
            scheduledTime: item.booking.scheduled_time ?? undefined,
            prealertSent: item.booking.prealert_sent ?? undefined,
            requestStatus: item.status ?? undefined,
            timeoutAt: item.timeout_at,
            source: "heartbeat",
          });
        }
      } catch (e) {
        console.warn("[Polling] poll threw:", e);
      } finally {
        inFlightRef.current = false;
      }
    };

    const restartInterval = () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      const period = isForegroundRef.current ? POLL_FOREGROUND_MS : POLL_BACKGROUND_MS;
      intervalRef.current = window.setInterval(pollOnce, period);
      console.log(`[Polling] interval = ${period}ms (${isForegroundRef.current ? "foreground" : "background"})`);
    };

    // 1. Poll once immediately on app open / hook mount
    pollOnce();
    restartInterval();

    // 2. Web: visibilitychange
    const onVis = () => {
      const visible = document.visibilityState === "visible";
      isForegroundRef.current = visible;
      restartInterval();
      if (visible) pollOnce(); // immediate check on resume
    };
    document.addEventListener("visibilitychange", onVis);

    // 2b. Reconnect backfill: realtime reconnect or network back online.
    const onResync = () => pollOnce();
    window.addEventListener(OFFERS_RESYNC_EVENT, onResync);
    window.addEventListener("online", onResync);

    // 3. Native: Capacitor appStateChange
    let nativeSub: { remove: () => Promise<void> | void } | null = null;
    let disposed = false;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener("appStateChange", (s) => {
        isForegroundRef.current = s.isActive;
        restartInterval();
        if (s.isActive) pollOnce();
      })
        .then((sub) => { if (disposed) void sub.remove(); else nativeSub = sub; })
        .catch(() => { /* interval + visibility still run */ });
    }

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(OFFERS_RESYNC_EVENT, onResync);
      window.removeEventListener("online", onResync);
      disposed = true;
      void nativeSub?.remove();
    };
  }, [workerId, isOnline]);
}
