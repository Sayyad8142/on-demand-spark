import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { syncTokenToBackend } from '@/lib/pushToken';
import { createPushListenerLifetime } from '@/lib/pushListenerLifetime';

const lifetime = createPushListenerLifetime();
export const stopNativePush = lifetime.stop;

/**
 * initNativePush — Registers the device for push notifications and sets up
 * foreground/tap listeners.
 *
 * Listeners are attached before registration, even while permission is denied.
 * Registration/rotation uses the shared session-verified token writer;
 * the background native service and resume sync cover a sleeping WebView.
 */
export async function initNativePush(userId?: string) {
  if (!Capacitor.isNativePlatform()) {
    console.log('⏭️ Not native platform, skipping push init');
    return;
  }

  console.log('🔔 initNativePush called for user:', userId);

  return lifetime.start(userId, async (current, add) => {
    let lastSyncedToken: string | null = null;

    await add(PushNotifications.addListener('registration', async (token) => {
      console.log('🎯 [push.ts] FCM token received (len=' + token.value.length + ')');
      if (current() && userId && token.value !== lastSyncedToken) {
        const synced = await syncTokenToBackend(token.value, userId, 'native-registration-event');
        if (current() && synced) lastSyncedToken = token.value;
      }
    }));

    await add(PushNotifications.addListener('registrationError', (err) => {
      if (current()) console.error('Registration error:', err);
    }));

    await add(PushNotifications.addListener('pushNotificationReceived', (notification) => {
      if (!current()) return;
      console.log('Push received (fg):', notification.data?.type ?? 'unknown');
      const data = notification.data || {};
      if (data.type === 'BOOKING_CANCELLED') {
        window.dispatchEvent(new CustomEvent('bookingCancelledAlert', {
          detail: { bookingId: data.bookingId || data.booking_id, source: 'capacitor-push' },
        }));
      } else if (data.type === 'BOOKING_REASSIGNED') {
        import('@/lib/bookingReassign').then(({ handleBookingReassigned }) =>
          current() && handleBookingReassigned(data.bookingId || data.booking_id, 'capacitor-push')
        );
      }
    }));

    await add(PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      if (current()) console.log('Push action:', action.actionId);
    }));
  if (!current()) return;
  let permStatus = await PushNotifications.checkPermissions();
  if (!current()) return;
  console.log('📱 Current permission status:', permStatus);

  if (permStatus.receive === 'denied') {
    console.warn('⚠️ Booking alerts are disabled. Please enable notifications to receive jobs.');
    return;
  }

  if (permStatus.receive !== 'granted') {
    console.log('🔐 Requesting push permissions...');
    permStatus = await PushNotifications.requestPermissions();
    if (!current()) return;
    console.log('📱 Permission result:', permStatus);
  }

  if (permStatus.receive !== 'granted') {
    console.warn('⚠️ Push permission not granted');
    return;
  }

  await PushNotifications.register();
  });
}
