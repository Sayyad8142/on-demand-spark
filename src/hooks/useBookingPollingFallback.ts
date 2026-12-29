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
 *   - every 30s while worker is online + native app is backgrounded but alive
 *   - no web-hidden/offline-network reads; failures back off with jitter to 60s
 */

import { useEffect, useRef } from "react";
import { startReadLoop } from "@/lib/readLoop";
import { boundedRead } from "@/lib/requestTimeout";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { processIncomingBooking } from "@/services/bookingAlertCoordinator";
import { canShowWorkerBookingOffer, logScheduledOfferDecision } from "@/lib/scheduledBookingGuards";
import { OFFERS_RESYNC_EVENT } from "@/lib/offerFreshness";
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
  const reportedMissedRef = useRef(new Set<string>());

  useEffect(() => {
    if (!workerId || !isOnline) return;
    let disposed = false;
    const pollOnce = async (signal: AbortSignal) => {
      try {
        const { data, error } = await boundedRead(inner => supabase.functions.invoke("get-pending-worker-bookings", {
          body: {}, signal: inner,
        }), signal);
        if (disposed || signal.aborted) return;
        if (error) {
          console.warn("[Polling] get-pending-worker-bookings error:", error.message);
          return false;
        }
        if (!data || !Array.isArray((data as { pending?: unknown }).pending)) return false;
        const items: PendingItem[] = (data as { pending: PendingItem[] }).pending;
        if (!items.length) return;

        console.log(`[Polling] Found ${items.length} pending booking(s) via fallback`);
        for (const item of items) {
          if (disposed || signal.aborted) return;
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
        return true;
      } catch (e) {
        console.warn("[Polling] poll threw:", e);
        return false;
      }
    };
    const stop = startReadLoop({
      read: pollOnce, intervalMs: POLL_FOREGROUND_MS,
      // Native backup remains required when OEMs delay FCM. Web hidden tabs need no poll.
      backgroundIntervalMs: Capacitor.isNativePlatform() ? POLL_BACKGROUND_MS : undefined,
      events: [OFFERS_RESYNC_EVENT],
    });
    return () => { disposed = true; stop(); };
  }, [workerId, isOnline]);
}
