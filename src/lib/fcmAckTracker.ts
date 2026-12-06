/**
 * FCM Ack Timeout Tracker.
 * Tracks exact booking/request/deadline generations so a delayed old timeout
 * cannot consume or report over a newer server-authorized retry.
 */

import { supabase } from "@/integrations/supabase/client";
import { reportMissedBooking } from "@/lib/missedBookingDiagnostics";

const ACK_TIMEOUT_MS = 20 * 1000;

type Resolution = "popup_shown" | "worker_seen" | "dismissed" | "assigned_elsewhere";

interface PendingOffer {
  bookingId: string;
  bookingRequestId?: string;
  timeoutAt?: string;
  startedAt: number;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingOffer>();
const identity = (bookingId: string, bookingRequestId?: string, timeoutAt?: string) => {
  const deadline = timeoutAt ? Date.parse(timeoutAt) : NaN;
  return `${bookingId}:${bookingRequestId ?? "legacy"}:${Number.isFinite(deadline) ? deadline : 0}`;
};

export function trackFcmOffer(bookingId: string, bookingRequestId?: string, timeoutAt?: string) {
  if (!bookingId) return;
  const key = identity(bookingId, bookingRequestId, timeoutAt);
  if (pending.has(key)) return;

  const timer = setTimeout(async () => {
    const entry = pending.get(key);
    if (!entry) return;
    pending.delete(key);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      let workerRowId: string | undefined;
      if (user) {
        const { data: w } = await supabase
          .from("workers")
          .select("id, last_notification_received_at")
          .or(`user_id.eq.${user.id},id.eq.${user.id}`)
          .maybeSingle();
        workerRowId = w?.id;
      }

      void reportMissedBooking({
        workerId: workerRowId,
        userId: user?.id,
        bookingId,
        bookingRequestId: entry.bookingRequestId,
        reason: "fcm_ack_timeout",
        extra: {
          source: "fcm_ack_tracker",
          ack_timeout_ms: ACK_TIMEOUT_MS,
          elapsed_ms: Date.now() - entry.startedAt,
          offer_deadline: entry.timeoutAt ?? null,
        },
      });
    } catch (e) {
      console.warn("[fcmAckTracker] timeout report failed", e);
    }
  }, ACK_TIMEOUT_MS);

  pending.set(key, { bookingId, bookingRequestId, timeoutAt, startedAt: Date.now(), timer });
}

export function resolveFcmOffer(bookingId: string, _resolution: Resolution, bookingRequestId?: string, timeoutAt?: string) {
  if (bookingRequestId || timeoutAt) {
    const key = identity(bookingId, bookingRequestId, timeoutAt);
    const entry = pending.get(key);
    if (entry) {
      clearTimeout(entry.timer);
      pending.delete(key);
    }
    return;
  }
  // Legacy callers know only the booking; close all its outstanding generations.
  for (const [key, entry] of pending) {
    if (entry.bookingId !== bookingId) continue;
    clearTimeout(entry.timer);
    pending.delete(key);
  }
}

export function clearFcmOfferTracking() {
  for (const e of pending.values()) clearTimeout(e.timer);
  pending.clear();
}
