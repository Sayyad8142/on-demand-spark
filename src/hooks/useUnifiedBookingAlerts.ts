import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { tryAccept, rejectBooking } from "@/lib/bookingActions";
import { toast } from "@/hooks/use-toast";
import { Capacitor } from "@capacitor/core";
import {
  BookingAlert,
  onNewAlert,
  onAlertDismissed,
  dismissAlert,
  invalidateOffer,
  retireOfferGeneration,
  markAcceptedByMe,
  isOwnAcceptance,
  pruneShownBookings,
} from "@/services/bookingAlertCoordinator";
import { classifyAcceptResult, canRetryAccept } from "@/lib/acceptOutcome";
import { claimDeviceAcceptance, releaseDeviceAcceptance } from "@/lib/deviceAcceptLock";
import { postBookingAlertFallback } from "@/lib/bookingAlertFallback";
import { buildNativeOverlayPayload } from "@/lib/nativeOverlayPayload";
import { acceptMessage } from "@/lib/acceptMessage";
import { displayText } from "@/i18n/display";

/**
 * Unified booking alert hook that:
 * 1. Listens to coordinator for new alerts (from any source)
 * 2. Shows the alert UI (web modal or native overlay)
 * 3. Handles accept/reject
 * 4. Integrates with existing bookings realtime (Layer 1 via FCM handled elsewhere)
 *
 * Also sets up the bookings INSERT realtime listener as before, but routes
 * through the coordinator for dedup.
 */
interface NativeOverlayTrigger {
  showBookingOverlay?: (opts: { booking: string }) => Promise<void> | void;
}

export function useUnifiedBookingAlerts(
  userId: string | undefined,
  isOnline: boolean,
  _match: (b: Record<string, unknown>) => boolean,
  workerId?: string | null
) {
  const [pending, setPending] = useState<BookingAlert | null>(null);

  // Listen to coordinator for alerts from ALL sources
  useEffect(() => {
    const unsub = onNewAlert((alert) => {
      console.log("🔔 [UnifiedAlerts] New alert from coordinator:", alert.bookingId);
      // Coordinator supplies a monotonic lease. Legacy direct listeners keep
      // the previous expiry guard, never trusting a payload to bypass native validation.
      if (alert.displayRemaining ? alert.displayRemaining() <= 0 : !canRetryAccept(alert.timeoutAt)) return;
      setPending(alert);
      // A listener receiving data does not prove the alert was visible.

      // Trigger the native Android pop-up. The native pop-up sends its own
      // popup_shown ACK only once it is really on screen. Home has no in-app
      // offer card, so this path must never claim popup_shown itself; when the
      // pop-up cannot open, a backup notification is posted instead.
      const plugin = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
        ? (window as unknown as { Capacitor?: { Plugins?: { OverlayPlugin?: NativeOverlayTrigger } } })
            .Capacitor?.Plugins?.OverlayPlugin ?? null
        : null;
      const bookingJson = buildNativeOverlayPayload(alert, 0);
      if (plugin?.showBookingOverlay && bookingJson) {
        console.log("🚀 Triggering native overlay from coordinator");
        Promise.resolve()
          .then(() => plugin.showBookingOverlay({ booking: bookingJson }))
          .catch((err: unknown) => {
            console.error("❌ Native overlay trigger failed:", err instanceof Error ? err.message : err);
            void postBookingAlertFallback(alert);
          });
      }

      if (!alert.deliveryRetry) toast({ title: "New booking available" });
    });

    const offDismiss = onAlertDismissed((bookingId) => {
      setPending(current => current?.bookingId === bookingId ? null : current);
    });
    return () => { unsub(); offDismiss(); };
  }, []);

  // Offers arrive through ONE coordinated system: booking_requests realtime
  // (useBookingRequestsRealtime), FCM, and the server polling backup
  // (useBookingPollingFallback, which also re-checks on resume / reconnect).
  // The old bookings-INSERT listener was removed: it duplicated those paths
  // and could surface bookings this worker was never offered (bypassing
  // dispatch order / favorite-worker priority). This channel now only closes
  // offers that another worker won.
  useEffect(() => {
    if (!userId || !isOnline) return;

    const channel = supabase
      .channel("booking-alerts-unified")
      // Listen for booking status changes to dismiss stale alerts
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "bookings",
          filter: "status=eq.assigned",
        },
        (payload) => {
          const b = payload.new as { id: string };
          // Our own acceptance assigned it — do not close our own booking.
          if (isOwnAcceptance(b.id)) {
            console.log("🛡️ [UnifiedAlerts] Assigned to this worker, keeping state", b.id);
            return;
          }
          // Assigned to someone — close this offer everywhere on this device
          // (web state + native popup/countdown/queue/tray). Idempotent.
          console.log("🔕 [UnifiedAlerts] Booking assigned, invalidating offer", b.id);
          invalidateOffer(b.id, pending?.bookingId === b.id ? pending?.bookingRequestId : undefined);
          if (pending?.bookingId === b.id) {
            setPending(null);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, isOnline]);

  // Periodic prune to prevent memory leak
  useEffect(() => {
    const interval = setInterval(pruneShownBookings, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const clearAlert = useCallback(() => {
    if (pending) dismissAlert(pending.bookingId);
    setPending(null);
  }, [pending]);

  const accept = useCallback(async () => {
    if (!pending) return;

    const bookingId = pending.bookingId;
    // Never extend an expired offer: once the server window has passed, close it.
    if (!(pending.displayRemaining ? pending.displayRemaining() > 0 : canRetryAccept(pending.timeoutAt))) {
      invalidateOffer(bookingId, pending.bookingRequestId);
      dismissAlert(bookingId);
      setPending(null);
      toast({ title: "This offer has expired" });
      return;
    }
    // Single flight across this screen, the pop-up and the full-screen alert.
    if (!(await claimDeviceAcceptance(bookingId))) {
      console.log("⚠️ [UnifiedAlerts] Accept ignored — already in flight", bookingId);
      return;
    }

    let outcome: ReturnType<typeof classifyAcceptResult> = "retry";
    toast({ title: displayText('Accepting booking…') });
    let message: string | undefined;
    let alreadyAccepted = false;
    try {
      const result = await tryAccept(bookingId, workerId || undefined, pending.timeoutAt, pending.bookingRequestId, pending.displayRemaining ? { remaining: pending.displayRemaining, generation: pending.diagnosticOfferGeneration } : undefined);
      outcome = classifyAcceptResult(result);
      message = result.error;
      alreadyAccepted = result.alreadyAccepted === true;
    } catch {
      outcome = "retry";
    }

    if (outcome === "won") {
      // Backend confirmed we won — protects against the assigned-listener
      // and the native poller closing our own booking as "taken".
      markAcceptedByMe(bookingId);
      window.dispatchEvent(new CustomEvent("bookingAccepted", { detail: { bookingId } }));
      await releaseDeviceAcceptance(bookingId, true);
      if (!alreadyAccepted) toast({ title: displayText('Booking accepted successfully.') });
      dismissAlert(bookingId);
      setPending(null);
      return;
    }

    await releaseDeviceAcceptance(bookingId, false);

    if (outcome === "retry") {
      // Temporary problem — keep the still-valid offer so she can tap again.
      toast({ title: acceptMessage(message), variant: "destructive" });
      return;
    }

    // closed / gone: close this offer everywhere on the phone. No retry.
    invalidateOffer(bookingId, pending.bookingRequestId);
    if (outcome === "closed") {
      window.dispatchEvent(new CustomEvent("bookingAcceptanceClosed", { detail: { bookingId } }));
      toast({ title: message, variant: "destructive" });
    } else {
      toast({ title: acceptMessage(message), variant: "destructive" });
    }
    dismissAlert(bookingId);
    setPending(null);
  }, [pending, workerId]);

  const rejectingRef = useRef<string | null>(null);
  const reject = useCallback(async () => {
    if (!pending || !userId) return;
    // Single flight: repeated taps never send parallel rejections.
    if (rejectingRef.current === pending.bookingId) return;
    rejectingRef.current = pending.bookingId;
    try {
    if (!(pending.displayRemaining ? pending.displayRemaining() > 0 : canRetryAccept(pending.timeoutAt))) {
      retireOfferGeneration(pending.bookingId, pending.timeoutAt);
      setPending(null);
      toast({ title: "This offer has expired" });
      return;
    }

    const result = await rejectBooking(pending.bookingId, undefined, pending.timeoutAt, pending.bookingRequestId, pending.displayRemaining ? { remaining: pending.displayRemaining, generation: pending.diagnosticOfferGeneration } : undefined);
    if (result.success) {
      toast({ title: result.shouldNotify ? "Booking offered to next available workers" : "Booking rejected" });
    } else if (result.offerGone) {
      toast({ title: result.error === "offer-expired" ? "This offer has expired" : "This booking is no longer available" });
    } else {
      // Not confirmed — keep the offer open so she can try again.
      toast({
        title: result.error === "session-expired" ? "Please log in again to reject" : "Couldn't reject. Please try again.",
        variant: "destructive",
      });
      return;
    }

    retireOfferGeneration(pending.bookingId, pending.timeoutAt);
    setPending(null);
    } finally {
      rejectingRef.current = null;
    }
  }, [pending, userId, workerId]);

  // Convert BookingAlert to the shape expected by SimulatedOverlayModal
  const pendingForModal = pending
    ? {
        id: pending.bookingId,
        service_type: pending.serviceType,
        cust_name: pending.custName,
        community: pending.community,
        flat_no: pending.flatNo,
        price_inr: pending.priceInr,
        timeoutAt: pending.timeoutAt,
      }
    : null;

  return { pending: pendingForModal, accept, reject, clearAlert };
}
