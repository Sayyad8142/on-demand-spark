import { createReconnectDetector, requestOffersResync } from "@/lib/offerFreshness";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { processIncomingBooking, invalidateOffer, retireOfferGeneration, isOwnAcceptance } from "@/services/bookingAlertCoordinator";
import { canShowWorkerBookingOffer, logScheduledOfferDecision } from "@/lib/scheduledBookingGuards";

/**
 * Realtime subscription on booking_requests table for this worker.
 * This is Layer 2 of the multi-layer receive system.
 * When a new booking_request row is inserted for this worker, it triggers
 * the centralized alert coordinator.
 */
export function useBookingRequestsRealtime(
  workerId: string | undefined | null,
  isOnline: boolean
) {
  useEffect(() => {
    if (!workerId || !isOnline) return;

    console.log("📡 [BookingRequests] Setting up realtime for worker:", workerId);

    const isReconnect = createReconnectDetector();
    const receive = async (payload: { new: Record<string, unknown> }) => {
          const req = payload.new as {
            id: string; booking_id: string; status: string; timeout_at?: string | null; offer_generation?: number;
          };
          console.log("📡 [BookingRequests] New request:", req.id, "booking:", req.booking_id);

          if (req.status !== "pending") {
            console.log("📡 [BookingRequests] Non-pending status, skipping");
            return;
          }

          // Check if already timed out
          if (req.timeout_at && new Date(req.timeout_at) < new Date()) {
            console.log("📡 [BookingRequests] Already timed out, skipping");
            return;
          }

          // Fetch booking details
          const { data: booking } = await supabase
            .from("bookings")
            .select("id, cust_name, community, service_type, flat_no, price_inr, status, booking_type, scheduled_date, scheduled_time, prealert_sent")
            .eq("id", req.booking_id)
            .maybeSingle();

          if (!booking || booking.status !== "pending") {
            console.log("📡 [BookingRequests] Booking not pending, skipping");
            return;
          }

          const offerLogInput = { ...booking, request_status: req.status };
          if (!canShowWorkerBookingOffer(offerLogInput)) {
            logScheduledOfferDecision(offerLogInput, "realtime", false);
            console.log("📡 [BookingRequests] Scheduled request hidden until prealert_sent=true", booking.id);
            return;
          }

          logScheduledOfferDecision(booking, "realtime", true);

          await processIncomingBooking({
            bookingId: booking.id,
            bookingRequestId: req.id,
            diagnosticOfferGeneration: req.offer_generation,
            custName: booking.cust_name || "Customer",
            community: booking.community || "",
            serviceType: booking.service_type || "",
            flatNo: booking.flat_no || "",
            priceInr: booking.price_inr ?? 0,
            bookingType: booking.booking_type,
            scheduledDate: booking.scheduled_date ?? undefined,
            scheduledTime: booking.scheduled_time ?? undefined,
            prealertSent: booking.prealert_sent ?? undefined,
            requestStatus: req.status ?? undefined,
            timeoutAt: req.timeout_at,
            source: "realtime_requests",
          });
    };
    const channel = supabase
      .channel(`booking-requests:${workerId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "booking_requests", filter: `worker_id=eq.${workerId}` }, receive)
      // Also listen for booking_request status changes (e.g., another worker accepted)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "booking_requests",
          filter: `worker_id=eq.${workerId}`,
        },
        (payload) => {
          const req = payload.new as { id: string; booking_id: string; status: string; timeout_at?: string | null };
          if (req.status === "pending") { void receive(payload); return; }
          // Another worker won the booking (status becomes lost/expired/…),
          // or this request was otherwise closed: kill the offer on this
          // device immediately — popup, countdown, queue entry and tray.
          if (req.status !== "pending") {
            // Our own accepted request also leaves 'pending' — never close it.
            if (req.status === "accepted" || isOwnAcceptance(req.booking_id)) {
              console.log("🛡️ [BookingRequests] Own acceptance, keeping offer state", req.booking_id);
              return;
            }
            console.log("🚫 [BookingRequests] Request closed:", req.status, req.booking_id);
            if (req.status === "lost") invalidateOffer(req.booking_id, req.id);
            else retireOfferGeneration(req.booking_id, req.timeout_at);
          }
        }
      )
      .subscribe((status) => {
        console.log("📡 [BookingRequests] Subscription:", status);
        if (isReconnect(status)) requestOffersResync("realtime_reconnect");
      });

    return () => {
      console.log("📡 [BookingRequests] Cleaning up realtime");
      supabase.removeChannel(channel);
    };
  }, [workerId, isOnline]);
}
