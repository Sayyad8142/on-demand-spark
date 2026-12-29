import { numericOfferGeneration, rememberOfferObservation } from "@/lib/offerObservation";
import { payoutEventType, payoutEventForWorker } from '@/lib/payoutEvents';
import { supabase } from '@/integrations/supabase/client';
import { BANK_REGISTERED_EVENT, PAYOUT_SUCCESS_EVENT, isBankRegistered, isPayoutSuccess, parsePayoutSuccess } from '@/lib/payoutSuccessNotification';
/**
 * FCM initialization module.
 *
 * Token lifecycle is handled by useFCMTokenSync.
 * This file handles foreground notification routing and notification-tap handling,
 * now routing through the centralized BookingAlertCoordinator for dedup.
 */

import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { processIncomingBooking } from '@/services/bookingAlertCoordinator';
import { logScheduledOfferDecision } from '@/lib/scheduledBookingGuards';
import { parseFcmOffer } from '@/lib/fcmOffer';
import { extractAckToken, rememberAckToken } from '@/lib/bookingAck';
import { fcmOfferDeadline, isBookingAlertMessage } from '@/lib/fcmOffer';
import { requestOffersResync } from '@/lib/offerFreshness';
import { createPushListenerLifetime } from '@/lib/pushListenerLifetime';

const lifetime = createPushListenerLifetime();
export const stopFCM = lifetime.stop;

export async function initFCM(userId?: string) {
  if (!Capacitor.isNativePlatform()) {
    console.log('FCM: not native platform, skipping');
    return;
  }
  
  return lifetime.start(userId, async (current, add) => {
  console.log('🔔 Initializing FCM notification handlers...');
  
  // Both receive surfaces use the same absolute-deadline contract.
  const route = async (data: Record<string, unknown>, tapped: boolean) => {
    if (!current()) return;
    const bookingId = typeof data.bookingId === 'string' ? data.bookingId
      : typeof data.booking_id === 'string' ? data.booking_id : undefined;
    // Payout messages: native Android is the only displayer; JS refreshes/routes only.
    if (isBankRegistered(data) || isPayoutSuccess(data) || payoutEventType(data)) {
      // Stale pushes may refresh own server data, never display a payment or another account's data.
      const { data: session } = await supabase.auth.getSession();
      if (!current() || !session.session || (userId && session.session.user.id !== userId)) return;
      const { data: own, error } = await supabase.rpc('_my_worker_id');
      if (!current() || error || !payoutEventForWorker(data, typeof own === 'string' ? own : null)) return;
      const p = parsePayoutSuccess(data);
      window.dispatchEvent(new CustomEvent(isBankRegistered(data) ? BANK_REGISTERED_EVENT : PAYOUT_SUCCESS_EVENT, { detail: { payoutId: p?.payoutId ?? (typeof data.payout_id === 'string' ? data.payout_id.toLowerCase() : null), tapped } }));
      if (tapped && !isBankRegistered(data)) {
        window.dispatchEvent(new CustomEvent('native:navigate', { detail: { screen: 'payouts', payoutId: p?.payoutId ?? data.payout_id } }));
      }
      return;
    }
    if (data.type === 'BOOKING_REASSIGNED') {
      const { handleBookingReassigned } = await import('@/lib/bookingReassign');
      if (!current()) return;
      handleBookingReassigned(bookingId, tapped ? 'fcm-tap' : 'fcm');
      return;
    }
    if (data.type === 'BOOKING_CANCELLED') {
      if (bookingId) {
        const { dismissAlert } = await import('@/services/bookingAlertCoordinator');
        if (!current()) return;
        dismissAlert(bookingId);
        window.dispatchEvent(new CustomEvent('bookingCancelledAlert', {
          detail: { bookingId, source: tapped ? 'fcm-tap' : 'fcm' },
        }));
      }
      return;
    }
    const clientEventAt = new Date().toISOString();
    const ackToken = extractAckToken(data) ?? undefined;
    if (!tapped && bookingId && isBookingAlertMessage(data)
      && String(data.actionable ?? 'true').toLowerCase() !== 'false') {
      const bookingRequestId = typeof data.booking_request_id === 'string' ? data.booking_request_id
        : typeof data.bookingRequestId === 'string' ? data.bookingRequestId : undefined;
      rememberOfferObservation(bookingRequestId, data.offer_generation, fcmOfferDeadline(data));
      // Record an actual receipt even when expiry must be recovered. A tap,
      // poll or successful acceptance is never substituted for push receipt.
      import('@/lib/bookingAck').then(({ ackBookingDelivery }) =>
        current() && ackBookingDelivery({ bookingId, bookingRequestId, ackToken, clientEventAt, offerGeneration: numericOfferGeneration(data.offer_generation), timeoutAt: fcmOfferDeadline(data), event: 'push_received' })
      ).catch(() => {});
    }
    const offer = parseFcmOffer(data, Date.now(), true); // Coordinator, not the phone clock, authorizes display.
    if (!offer) {
      if (bookingId && isBookingAlertMessage(data)
        && String(data.actionable ?? 'true').toLowerCase() !== 'false' && !fcmOfferDeadline(data)) {
        // The single polling reader retrieves the actual server request. Never
        // synthesize an expiry from send time, tap time or the local clock.
        requestOffersResync('fcm_missing_expiry');
      }
      return;
    }
    if (ackToken) rememberAckToken({ ...offer, ackToken });
    logScheduledOfferDecision(offer, 'fcm', true);
    if (!tapped) {
      import('@/lib/fcmAckTracker').then(({ trackFcmOffer }) =>
        current() && trackFcmOffer(offer.bookingId, offer.bookingRequestId, offer.timeoutAt)
      ).catch(() => {});
    }
    await processIncomingBooking({ ...offer, ackToken, receiptObserved: !tapped });
  };
  await add(PushNotifications.addListener('pushNotificationReceived', notification =>
    route(notification.data || {}, false)));
  await add(PushNotifications.addListener('pushNotificationActionPerformed', notification =>
    route(notification.notification.data || {}, true)));

  console.log('✅ FCM notification handlers initialized');
  });
}

/**
 * @deprecated Token saving is now handled by useFCMTokenSync hook.
 */
export async function saveFCMToken(_userId: string) {
  console.log('ℹ️ saveFCMToken() is deprecated — token sync handled by useFCMTokenSync hook');
}
