package app.didisnow.worker;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class MyFirebaseService extends FirebaseMessagingService {
  private static final String TAG = "MyFirebaseService";
  private static final String CHANNEL_ID = "booking_alerts";
  private static final String CANCELLATION_CHANNEL_ID = "booking_cancellations_urgent";
  private static final int NOTIFICATION_ID = 12345;

  @Override
  public void onCreate() {
    super.onCreate();
    // Fix 2: Pre-create notification channel early so fallback notifications
    // never fail silently on Android 8+ due to missing channel.
    createNotificationChannel();
    createCancellationNotificationChannel();
  }

  @Override
  public void onMessageReceived(RemoteMessage message) {
    // Practice messages MUST exit before logging payloads, heartbeat, ACKs or live offer routing.
    if ("PRACTICE_BOOKING".equals(message.getData().get("type"))) {
      PracticePushReceiver.receive(getApplicationContext(), message.getData());
      return;
    }
    // Admin test notifications exit before booking routing, OfferQueue, booking ACKs and practice preemption.
    if (TelemetryProbe.handle(getApplicationContext(), message.getData())) {
      return;
    }
    // Payout success is display-only: exits before booking routing, practice preemption and ACKs.
    if (PayoutSuccessNotifier.handle(getApplicationContext(), message.getData())) {
      return;
    }
    // Inactivity reminder: own presenter, yields to bookings/OTP, never enters booking routing or ACKs.
    if (ReconnectReminderNotifier.handle(getApplicationContext(), message.getData())) {
      return;
    }
    // Cashfree beneficiary registration is display-only and never enters booking routing.
    if (BankRegisteredNotifier.handle(getApplicationContext(), message.getData())) {
      return;
    }
    // Any real booking-related message makes an open practice alert yield immediately
    // (keep-alive pings excluded; never throws, never changes the real message handling).
    String practiceCheckType = message.getData().get("type");
    if (!"PING".equals(practiceCheckType) && !"START_OTP_REMINDER_CANCEL".equals(practiceCheckType)) {
      PracticeSession.preempt(getApplicationContext());
    }

    Log.d(TAG, "═══════════════════════════════════════════════════════════");
    Log.d(TAG, "📩 FCM MESSAGE RECEIVED");
    Log.d(TAG, "═══════════════════════════════════════════════════════════");
    Log.d(TAG, "📩 From: " + message.getFrom());
    Log.d(TAG, "📩 Message ID: " + message.getMessageId());
    WorkerLog.INSTANCE.add(getApplicationContext(), "FCM", "onMessageReceived id=" + message.getMessageId());

    // Notify backend that this device is reachable (updates last_notification_received_at)
    // AND fire a heartbeat so reachability telemetry is fresh even from a killed app.
    new Thread(new Runnable() {
      @Override public void run() {
        BackendSync.INSTANCE.pingBootSync(getApplicationContext(), "fcm_received", null);
        BackendSync.INSTANCE.sendHeartbeat(getApplicationContext(), "fcm_received");
      }
    }, "fcm-recv-ping").start();

    
    // Never log signed tokens or private booking payloads.
    Map<String, String> data = message.getData();
    Log.d(TAG, "Payload keys: " + data.keySet());
    
    if (message.getNotification() != null) {
      Log.d(TAG, "📬 Notification payload present: " + message.getNotification().getTitle() + " - " + message.getNotification().getBody());
    } else {
      Log.d(TAG, "📬 No notification payload (data-only message) - GOOD for overlay!");
    }
    
    String type = data.get("type");
    boolean bookingAlert = "BOOKING_ALERT".equals(type) || "BOOKING_ALERT_RETRY".equals(type);
    boolean deliveryRetry = "BOOKING_ALERT_RETRY".equals(type)
        || "true".equalsIgnoreCase(data.get("delivery_retry"))
        || "true".equalsIgnoreCase(data.get("retry"));
    String bookingType = data.get("offer_booking_type");
    if (bookingType == null || bookingType.isEmpty()) bookingType = data.get("booking_type"); // "instant" or "scheduled"
    Log.d(TAG, "🏷️ Message type: " + type);
    Log.d(TAG, "🏷️ Booking type: " + bookingType);

    // Start OTP reminder cancel (data-only, idempotent, booking-scoped). No UI.
    if ("START_OTP_REMINDER_CANCEL".equals(type)) {
      try {
        StartOtpReminderCanceller.cancel(getApplicationContext(), data.get("booking_id"), data.get("worker_uid"));
      } catch (Exception e) {
        Log.e(TAG, "Start OTP reminder cancel failed", e);
      }
      return;
    }

    // Phase 2: silent keepalive PING — ack via background worker, no UI.
    if ("PING".equals(type)) {
      Log.d(TAG, "📡 Keepalive PING — enqueuing ack worker");
      WorkerLog.INSTANCE.add(getApplicationContext(), "KEEPALIVE", "PING received");
      try {
        androidx.work.WorkManager.getInstance(getApplicationContext()).enqueue(
          new androidx.work.OneTimeWorkRequest.Builder(KeepaliveAckWorker.class).build()
        );
      } catch (Exception e) {
        Log.e(TAG, "Failed to enqueue KeepaliveAckWorker", e);
      }
      return;
    }
    
    try {
      if ("BOOKING_CANCELLED".equals(type)) {
        String bookingId = data.get("bookingId");
        if (bookingId == null || bookingId.isEmpty()) bookingId = data.get("booking_id");
        // A push is only a hint: never release the active-booking lock, stop Start OTP
        // alarms or claim "cancelled" here. Only the pending offer is dropped (Accept is
        // server-checked anyway); the app re-reads the booking and confirms (CancellationSignalRules).
        bookingId = NativeEventScript.safeId(bookingId);
        Log.w(TAG, "BOOKING_CANCELLED hint received for booking_id=" + bookingId);
        if (bookingId.isEmpty()) return;
        try { OfferQueue.INSTANCE.remove(getApplicationContext(), bookingId, null); } catch (Exception e) { Log.e(TAG, "offer drop failed", e); }
        broadcastCancellationToWebView(bookingId);
        showCancellationNotification(bookingId);
        return;
      }

      if ("BOOKING_REASSIGNED".equals(type)) {
        String bookingId = data.get("bookingId");
        if (bookingId == null || bookingId.isEmpty()) bookingId = data.get("booking_id");
        bookingId = NativeEventScript.safeId(bookingId);
        Log.w(TAG, "[BOOKING_REASSIGNED_RECEIVED] booking_id=" + bookingId);
        if (bookingId.isEmpty()) return;
        // A push is only a hint: never release the active-booking lock or stop Start OTP
        // alarms here. Only the pending offer is dropped; the app re-reads the booking and
        // releases the lock after the server confirms the reassignment (bookingEndRelease).
        try { OfferQueue.INSTANCE.remove(getApplicationContext(), bookingId, null); } catch (Exception e) { Log.e(TAG, "offer drop failed", e); }
        try {
          getSharedPreferences("worker_prefs", MODE_PRIVATE)
            .edit()
            .putString("pending_reassigned_booking_id", bookingId != null ? bookingId : "")
            .putLong("pending_reassigned_booking_at", System.currentTimeMillis())
            .apply();
          Intent intent = new Intent("BOOKING_REASSIGNED_ALERT");
          intent.putExtra("booking_id", bookingId != null ? bookingId : "");
          LocalBroadcastManager.getInstance(this).sendBroadcast(intent);
        } catch (Exception e) {
          Log.e(TAG, "Failed to broadcast BOOKING_REASSIGNED", e);
        }
        return;
      }

      // Handle BOOKING_ALERT for BOTH instant AND scheduled bookings
      if (bookingAlert) {
        NotificationDiagnostics.rememberOffer(getApplicationContext(), data.get("booking_request_id") != null ? data.get("booking_request_id") : data.get("bookingRequestId"), data.get("offer_generation"));
        NotificationDiagnostics.record(getApplicationContext(), "fcm_received", data.get("booking_id") != null ? data.get("booking_id") : data.get("bookingId"),
            data.get("booking_request_id") != null ? data.get("booking_request_id") : data.get("bookingRequestId"), "received");
        Log.d(TAG, "═══════════════════════════════════════════════════════════");
        Log.d(TAG, "🚨 BOOKING_ALERT DETECTED - " + (bookingType != null ? bookingType.toUpperCase() : "UNKNOWN") + " BOOKING");
        Log.d(TAG, "═══════════════════════════════════════════════════════════");
        
        // Get booking data - try both field names for compatibility
        String bookingId = data.get("bookingId");
        if (bookingId == null || bookingId.isEmpty()) {
          bookingId = data.get("booking_id");
        }
        
        String customer = data.get("customer");
        if (customer == null || customer.isEmpty()) customer = data.get("cust_name");
        String community = data.get("community");
        String serviceType = data.get("serviceType");
        if (serviceType == null || serviceType.isEmpty()) {
          serviceType = data.get("service_type");
        }

        // Flat number is intentionally sent as `flat_no` (location is blanked for privacy)
        String flatNo = data.get("flat_no");
        if (flatNo == null || flatNo.isEmpty()) {
          flatNo = data.get("flatNo"); // legacy
        }
        String buildingName = data.get("building_name");
        if (buildingName == null) buildingName = "";
        String location = data.get("location"); // legacy/compat
        if ((flatNo == null || flatNo.isEmpty()) && location != null && !location.isEmpty()) {
          flatNo = location;
        }

        String priceStr = data.get("price");
        if (priceStr == null || priceStr.isEmpty()) {
          priceStr = data.get("price_inr");
        }
        if (priceStr == null || priceStr.isEmpty()) {
          priceStr = data.get("priceInr");
        }

        int price = 0;
        try {
          if (priceStr != null && !priceStr.isEmpty()) {
            // Support values like "200", "200.0", "₹200"
            String normalized = priceStr.replaceAll("[^0-9.]", "");
            if (!normalized.isEmpty()) {
              if (normalized.contains(".")) {
                price = (int) Math.round(Double.parseDouble(normalized));
              } else {
                price = Integer.parseInt(normalized);
              }
            }
          }
        } catch (Exception e) {
          Log.w(TAG, "⚠️ Failed to parse price: " + priceStr, e);
        }

        String scheduledTime = data.get("scheduled_time"); // Human-readable scheduled time
        String scheduledDate = data.get("scheduled_date");
        String scheduledTimeRaw = data.get("scheduled_time_raw");
        boolean prealertSent = "true".equalsIgnoreCase(data.get("prealert_sent"));

        // Do not log customer names, addresses, prices or other private payload values.
        Log.d(TAG, "📋 Booking offer parsed: id=" + bookingId + " type=" + bookingType + " retry=" + deliveryRetry);
        
        // Validate critical data
        if (bookingId == null || bookingId.isEmpty()) {
          Log.e(TAG, "❌ CRITICAL: No bookingId in FCM payload! Cannot show overlay.");
          Log.e(TAG, "❌ Payload keys: " + data.keySet()); // never log values (ack_token)
          NotificationDiagnostics.record(getApplicationContext(), "payload_validated", null, null, "missing_booking_id");
          return;
        }

        // Authoritative offer expiry (epoch seconds), including the executable Admin sender aliases.
        long expiresAtSec = parseEpoch(data.get("expires_at"));
        if (expiresAtSec <= 0L) expiresAtSec = parseEpoch(data.get("offer_expires_at"));
        if (expiresAtSec <= 0L) expiresAtSec = parseEpoch(data.get("offerExpiresAt"));
        if (expiresAtSec <= 0L) expiresAtSec = parseEpoch(data.get("timeout_at"));
        long sentAtSec = parseEpoch(data.get("sent_at"));
        int ttlSeconds = 60;
        try {
          String ttlRaw = data.get("ttl_seconds");
          if (ttlRaw != null && !ttlRaw.isEmpty()) ttlSeconds = Integer.parseInt(ttlRaw.trim());
        } catch (Exception ignored) {}

        // booking_request_id may be supplied per-worker by backend for unambiguous ACK
        String bookingRequestId = data.get("booking_request_id");
        if (bookingRequestId == null || bookingRequestId.isEmpty()) bookingRequestId = data.get("bookingRequestId");
        if (bookingRequestId != null && bookingRequestId.isEmpty()) bookingRequestId = null;

        String committedOfferId = OfferAcceptanceContract.uuidOrNull(data.get("offer_id"));
        String offerGeneration = OfferAcceptanceContract.generationOrNull(data.get("offer_generation"),
            committedOfferId != null ? committedOfferId : bookingRequestId);

        NotificationDiagnostics.record(getApplicationContext(), "payload_validated", bookingId, bookingRequestId, "valid");

        // Phase 1C: signed ack token — echoed unchanged in every ACK body.
        String ackToken = data.get("ack_token");
        if (ackToken != null && ackToken.isEmpty()) ackToken = null;

        // 📨 ACK push_received — tell backend this device received the alert.
        // Fire-and-forget on a background thread so we never block the FCM handler.
        Log.d(TAG, "📨 [ACK] Sending push_received for booking_id=" + bookingId + " req=" + bookingRequestId);
        BackendSync.INSTANCE.ackDeliveryAsync(getApplicationContext(), bookingId, "push_received", bookingRequestId, ackToken);

        // The BACKEND decides what is an actionable worker offer. Instant and
        // scheduled offers share one contract: a BOOKING_ALERT with
        // actionable != "false" always opens the native offer UI. Informational
        // pushes must set actionable=false explicitly.
        String actionable = data.get("actionable");
        if ("false".equalsIgnoreCase(actionable)) {
          Log.w(TAG, "🔕 Informational booking notification (actionable=false) — tray only. booking_id=" + bookingId
              + ", booking_type=" + bookingType
              + ", scheduled_at=" + scheduledDate + "T" + scheduledTimeRaw
              + ", shown_to_worker=false");
          showBookingNotification(bookingId, bookingType);
          return;
        }



        // Build the canonical offer intent ONCE — it is the source of truth for
        // the FIFO queue, the overlay service, the fallback activity and the
        // actionable tray notification.
        Intent serviceIntent = new Intent(this, BookingOverlayService.class);
        serviceIntent.putExtra("mode", "show");
        serviceIntent.putExtra("booking_id", bookingId);
        if (bookingRequestId != null) serviceIntent.putExtra("booking_request_id", bookingRequestId);
        if (committedOfferId != null) serviceIntent.putExtra("offer_id", committedOfferId);
        if (data.get("offer_generation") != null) serviceIntent.putExtra("offer_generation", data.get("offer_generation"));
        if (ackToken != null) serviceIntent.putExtra("ack_token", ackToken);
        serviceIntent.putExtra("booking_type", bookingType != null ? bookingType : "instant");
        serviceIntent.putExtra("actionable", "true");
        serviceIntent.putExtra("prealert_sent", prealertSent);
        serviceIntent.putExtra("customer_name", customer != null ? customer : "New Customer");
        serviceIntent.putExtra("community", community != null ? community : "");
        serviceIntent.putExtra("service_type", serviceType != null ? serviceType : "Service");
        serviceIntent.putExtra("flat_no", flatNo != null ? flatNo : "");
        serviceIntent.putExtra("building_name", buildingName);
        serviceIntent.putExtra("price_inr", price);
        serviceIntent.putExtra("scheduled_time", scheduledTime != null ? scheduledTime : "");
        serviceIntent.putExtra("scheduled_date", scheduledDate != null ? scheduledDate : "");
        serviceIntent.putExtra("expires_at", expiresAtSec);
        serviceIntent.putExtra("sent_at", sentAtSec);
        serviceIntent.putExtra("ttl_seconds", ttlSeconds);
        serviceIntent.putExtra("delivery_retry", deliveryRetry);

        { // Every FCM offer needs an authenticated snapshot, even with a nonzero pushed expiry.
          // FCM runs off the UI thread. Fetch the own server row, never start a
          // new 60-second window; reconnect/app polling retries failed recovery.
          if (!OfferTimer.INSTANCE.recover(getApplicationContext(), serviceIntent)) {
            // An undated/expired actionable offer is not a new booking.
            // Resume/reconnect polling recovers any still-valid server offer.
            OfferQueue.INSTANCE.cancelNotification(getApplicationContext(), bookingId);
            return;
          }
          expiresAtSec = serviceIntent.getLongExtra("expires_at", 0L);
        }

        // Already assigned to another worker (delayed/duplicate alert):
        // no tray notification, no popup, no countdown.
        if (OfferQueue.INSTANCE.isTaken(getApplicationContext(), bookingId)) {
          Log.w(TAG, "🚫 BOOKING_ALERT ignored — booking already assigned elsewhere: " + bookingId);
          OfferQueue.INSTANCE.cancelNotification(getApplicationContext(), bookingId);
          return;
        }

        // FIFO queue: exact duplicates are ignored; a later server deadline replaces the old generation.
        OfferQueue.EnqueueResult queueResult = OfferQueue.EnqueueResult.REJECTED;
        try {
          org.json.JSONObject offer = OfferQueue.INSTANCE.offerFromIntent(serviceIntent);
          if (offer != null) {
            if (OfferQueue.INSTANCE.isLocallyBusy(getApplicationContext())) {
              Log.w(TAG, "🔒 Worker locally busy — offer not queued: " + bookingId);
              NotificationDiagnostics.record(getApplicationContext(), "offer_queue_inserted", bookingId, bookingRequestId, "worker_busy");
              return;
            }
            queueResult = OfferQueue.INSTANCE.enqueueDetailed(getApplicationContext(), offer);
          }
        } catch (Exception e) {
          Log.e(TAG, "OfferQueue enqueue failed", e);
          NotificationDiagnostics.record(getApplicationContext(), "offer_queue_inserted", bookingId, bookingRequestId, "storage_failed");
          // Diagnostics/storage failure must not suppress the compliant tray/popup fallback.
          queueResult = OfferQueue.EnqueueResult.ADDED;
        }

        NotificationDiagnostics.record(getApplicationContext(), "offer_queue_inserted", bookingId, bookingRequestId, queueResult.name().toLowerCase());
        if (queueResult == OfferQueue.EnqueueResult.DUPLICATE) {
          Log.d(TAG, "↩️ Duplicate/older BOOKING_ALERT for " + bookingId + " — no second popup");
          return;
        }
        if (queueResult == OfferQueue.EnqueueResult.REJECTED) {
          Log.d(TAG, "↩️ Invalid BOOKING_ALERT for " + bookingId + " — not queued");
          return;
        }
        if (queueResult == OfferQueue.EnqueueResult.REPLACED) {
          // The existing visible offer is recycled below without another sound/vibration.
          serviceIntent.putExtra("suppress_alert_sound", true);
        }

        // A duplicate/informational receipt must not restart the popup watchdog
        // after the actual popup already acknowledged. Only a new queued offer
        // expects presentation; popup_shown / worker_seen cancels this watchdog.
        try {
          AckWatchdogWorker.Companion.schedule(getApplicationContext(), bookingId, bookingRequestId, ObservationRules.INSTANCE.generation(data.get("offer_generation")), AckQueue.INSTANCE.tokenExpiryMs(ackToken) != null ? AckQueue.INSTANCE.tokenExpiryMs(ackToken) / 1000L : 0L);
        } catch (Exception e) {
          Log.w(TAG, "AckWatchdogWorker schedule failed", e);
        }

        boolean trayPosted = showBookingNotification(bookingId, bookingType, serviceIntent);
        NotificationDiagnostics.record(getApplicationContext(), "tray_notification_posted", bookingId, bookingRequestId, trayPosted ? "posted" : "blocked");
        if (OfferTimer.INSTANCE.remainingSecondsFrom(serviceIntent) <= 0) return;

        // Reuse the existing full-screen alert when one is visible; never open a second popup.
        if (BookingAlertActivity.isOfferVisible()) {
          launchBookingAlertActivity(bookingId, customer, community, serviceType, flatNo, price, bookingType, scheduledTime, prealertSent, bookingRequestId, committedOfferId, offerGeneration, ackToken, expiresAtSec, sentAtSec, ttlSeconds, buildingName, scheduledDate, deliveryRetry, serviceIntent.getBooleanExtra("suppress_alert_sound", false));
          return;
        }

        // Check overlay permission
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          if (!android.provider.Settings.canDrawOverlays(this)) {
            Log.e(TAG, "❌ CRITICAL: No overlay permission! Falling back to Activity.");
            NotificationDiagnostics.record(getApplicationContext(), "popup_blocked", bookingId, bookingRequestId, "overlay_permission");
            // Tell backend exactly why the popup will not appear via overlay
            BackendSync.INSTANCE.ackFailureAsync(getApplicationContext(), bookingId, "overlay_blocked", bookingRequestId, ackToken);
            // Try to show BookingAlertActivity as fallback
            launchBookingAlertActivity(bookingId, customer, community, serviceType, flatNo, price, bookingType, scheduledTime, prealertSent, bookingRequestId, committedOfferId, offerGeneration, ackToken, expiresAtSec, sentAtSec, ttlSeconds, buildingName, scheduledDate, deliveryRetry, serviceIntent.getBooleanExtra("suppress_alert_sound", false));
            return;
          } else {
            Log.d(TAG, "✅ Overlay permission granted");
          }
        }

        // Start BookingOverlayService to show system overlay
        // This works for BOTH instant AND scheduled bookings!
        Log.d(TAG, "🚀 Starting BookingOverlayService for " + bookingType + " booking...");

        // Try to get access token from SharedPreferences to pass via Intent
        try {
          String sessionJson = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
              .getString("didi_session", null);
          if (sessionJson != null && !sessionJson.isEmpty()) {
            org.json.JSONObject session = new org.json.JSONObject(sessionJson);
            String accessToken = session.optString("accessToken", "");
            if (!accessToken.isEmpty()) {
              serviceIntent.putExtra("ACCESS_TOKEN", accessToken);
              Log.d(TAG, "✅ Access token loaded and will be passed to overlay service");
            } else {
              Log.w(TAG, "⚠️ No accessToken in session JSON");
            }
          } else {
            Log.w(TAG, "⚠️ No session found in SharedPreferences");
          }
        } catch (Exception e) {
          Log.e(TAG, "❌ Failed to read session for token", e);
        }

        Log.d(TAG, "🚀 Starting BookingOverlayService with mode=show for " + bookingType + " booking...");

        try {
          // Use regular startService since BookingOverlayService is no longer a foreground service
          NotificationDiagnostics.record(getApplicationContext(), "popup_requested", bookingId, bookingRequestId, "overlay");
          startService(serviceIntent);
          Log.d(TAG, "✅ BookingOverlayService started successfully for " + bookingType + " booking!");
        } catch (Exception se) {
          Log.e(TAG, "❌ startService failed, falling back to BookingAlertActivity", se);
          NotificationDiagnostics.record(getApplicationContext(), "popup_failed", bookingId, bookingRequestId, "service_start");
          BackendSync.INSTANCE.ackFailureAsync(getApplicationContext(), bookingId, "popup_failed", bookingRequestId, ackToken);
          launchBookingAlertActivity(bookingId, customer, community, serviceType, flatNo, price, bookingType, scheduledTime, prealertSent, bookingRequestId, committedOfferId, offerGeneration, ackToken, expiresAtSec, sentAtSec, ttlSeconds, buildingName, scheduledDate, deliveryRetry, serviceIntent.getBooleanExtra("suppress_alert_sound", false));
        }

      } else {
        Log.d(TAG, "⏭️ Not a BOOKING_ALERT, type: " + type + " - skipping overlay");
      }
    } catch (Exception e) {
      Log.e(TAG, "❌ BOOKING_ALERT handling failed", e);
    }
  }

  /**
   * True only when the scheduled start is still more than 10 minutes away.
   * Unparseable/missing values return false so the offer is shown (fail-open).
   * IST (Asia/Kolkata) — scheduled bookings are stored in IST.
   */
  private boolean isBeforeScheduledDispatchWindow(String scheduledDate, String scheduledTimeRaw) {
    if (scheduledDate == null || scheduledDate.isEmpty()
        || scheduledTimeRaw == null || scheduledTimeRaw.isEmpty()) {
      return false;
    }
    try {
      String time = scheduledTimeRaw.length() >= 8 ? scheduledTimeRaw.substring(0, 8)
          : (scheduledTimeRaw.length() == 5 ? scheduledTimeRaw + ":00" : scheduledTimeRaw);
      java.text.SimpleDateFormat fmt =
          new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss", java.util.Locale.US);
      fmt.setTimeZone(java.util.TimeZone.getTimeZone("Asia/Kolkata"));
      java.util.Date start = fmt.parse(scheduledDate + " " + time);
      if (start == null) return false;
      long minutesUntilStart = (start.getTime() - System.currentTimeMillis()) / 60000L;
      return minutesUntilStart > 10;
    } catch (Exception e) {
      Log.w(TAG, "⚠️ scheduled window parse failed: " + scheduledDate + " " + scheduledTimeRaw, e);
      return false;
    }
  }


  
  /**
   * Launch BookingAlertActivity as fallback when overlay permission is not granted
   * or when starting the overlay service fails.
   * Works for BOTH instant AND scheduled bookings.
   */
  private static long parseEpoch(String raw) {
    if (raw == null || raw.trim().isEmpty()) return 0L;
    try {
      String v = raw.trim();
      if (v.matches("\\d+")) {
        long n = Long.parseLong(v);
        return n > 100000000000L ? n / 1000L : n; // millis → seconds
      }
      return java.time.Instant.parse(v).getEpochSecond();
    } catch (Exception e) {
      return 0L;
    }
  }

  private void launchBookingAlertActivity(String bookingId, String customer, String community,
                                           String serviceType, String location, int price,
                                            String bookingType, String scheduledTime, boolean prealertSent,
                                            String bookingRequestId, String committedOfferId, String offerGeneration,
                                            String ackToken,
                                            long expiresAtSec, long sentAtSec, int ttlSeconds,
                                            String buildingName, String scheduledDate,
                                            boolean deliveryRetry, boolean suppressAlertSound) {
    Log.d(TAG, "🚀 Launching BookingAlertActivity as fallback for " + bookingType + " booking");
    if (!BookingAlertActivity.isOfferVisible() && !MainActivity.canOpenBookingActivity(this)) {
      Log.d(TAG, "Background/locked: notification tap opens the booking alert");
      NotificationDiagnostics.record(getApplicationContext(), "popup_blocked", bookingId, bookingRequestId, "background_or_locked");
      return;
    }
    NotificationDiagnostics.record(getApplicationContext(), "popup_requested", bookingId, bookingRequestId, "activity");

    try {
      Intent activityIntent = new Intent(this, BookingAlertActivity.class);
      activityIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      activityIntent.putExtra("booking_id", bookingId);
      if (bookingRequestId != null) activityIntent.putExtra("booking_request_id", bookingRequestId);
      if (committedOfferId != null) activityIntent.putExtra("offer_id", committedOfferId);
      if (offerGeneration != null) activityIntent.putExtra("offer_generation", offerGeneration);
      if (ackToken != null) activityIntent.putExtra("ack_token", ackToken);
      activityIntent.putExtra("booking_type", bookingType != null ? bookingType : "instant");
      activityIntent.putExtra("actionable", "true");
      activityIntent.putExtra("prealert_sent", prealertSent);
      activityIntent.putExtra("customer_name", customer != null ? customer : "New Customer");
      activityIntent.putExtra("community", community != null ? community : "");
      activityIntent.putExtra("service_type", serviceType != null ? serviceType : "Service");
      activityIntent.putExtra("flat_no", location != null ? location : "");
      activityIntent.putExtra("building_name", buildingName != null ? buildingName : "");
      activityIntent.putExtra("price_inr", price);
      activityIntent.putExtra("scheduled_time", scheduledTime != null ? scheduledTime : "");
      activityIntent.putExtra("scheduled_date", scheduledDate != null ? scheduledDate : "");
      activityIntent.putExtra("expires_at", expiresAtSec);
      activityIntent.putExtra("sent_at", sentAtSec);
      activityIntent.putExtra("ttl_seconds", ttlSeconds);
      activityIntent.putExtra("delivery_retry", deliveryRetry);
      activityIntent.putExtra("suppress_alert_sound", suppressAlertSound);

      // Pass access token
      try {
        String sessionJson = getSharedPreferences("CapacitorStorage", MODE_PRIVATE)
            .getString("didi_session", null);
        if (sessionJson != null && !sessionJson.isEmpty()) {
          org.json.JSONObject session = new org.json.JSONObject(sessionJson);
          String accessToken = session.optString("accessToken", "");
          if (!accessToken.isEmpty()) {
            activityIntent.putExtra("ACCESS_TOKEN", accessToken);
          }
        }
      } catch (Exception e) {
        Log.e(TAG, "❌ Failed to read session for activity token", e);
      }

      startActivity(activityIntent);
      Log.d(TAG, "✅ BookingAlertActivity launched successfully for " + bookingType + " booking");
    } catch (Exception e) {
      Log.e(TAG, "❌ Failed to launch BookingAlertActivity", e);
      // Final fallback failed — record exactly why the popup never showed
      BackendSync.INSTANCE.ackFailureAsync(getApplicationContext(), bookingId, "popup_failed", bookingRequestId, ackToken);
      showPermissionNotification();
    }
  }


  @Override
  public void onNewToken(final String token) {
    super.onNewToken(token);
    // This custom Firebase service replaces Capacitor's MessagingService.
    // Forward rotation so the active WebView can synchronize the new token too.
    com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin.onNewToken(token);
    Log.d(TAG, "🔑 New FCM token received (len=" + token.length() + ")");
    WorkerLog.INSTANCE.add(getApplicationContext(), "TOKEN", "onNewToken len=" + token.length());
    // A practice session is bound to the previous token; end it.
    PracticeSession.onTokenChanged(getApplicationContext());

    // 1. Persist locally so JS layer can pick up on next app open.
    try {
      android.content.SharedPreferences prefs = getSharedPreferences("worker_prefs", MODE_PRIVATE);
      String previousToken = prefs.getString("pending_fcm_token", null);
      if (!token.equals(previousToken)) {
        prefs.edit()
            .putString("pending_fcm_token", token)
            .putString("last_known_fcm_token", token)
            .putLong("pending_fcm_token_timestamp", System.currentTimeMillis())
            .commit();
        Log.d(TAG, "✅ FCM token persisted to SharedPreferences for JS sync");
      } else {
        prefs.edit().putString("last_known_fcm_token", token).apply();
      }
    } catch (Exception e) {
      Log.e(TAG, "❌ Exception persisting FCM token", e);
    }

    // Pin the rotation callback to the initiating account and Firebase's current token.
    // The Admin device lease is still required to fence out a different/retired phone.
    final String initiatingUser = getSharedPreferences("worker_prefs", MODE_PRIVATE).getString("user_id", null);
    final long initiatingEpoch = NativeAccountLifetime.capture();
    if (initiatingUser == null) return;
    com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken().addOnSuccessListener(current -> {
      if (!token.equals(current) || !NativeAccountLifetime.current(initiatingEpoch)) return;
      new Thread(() -> {
        android.content.SharedPreferences login = getSharedPreferences("worker_prefs", MODE_PRIVATE);
        if (!NativeAccountLifetime.current(initiatingEpoch) || !initiatingUser.equals(login.getString("user_id", null)) || !login.contains("supabase_jwt")) return;
        BackendSync.INSTANCE.pingBootSync(getApplicationContext(), "manual", token);
        if (!NativeAccountLifetime.current(initiatingEpoch) || !initiatingUser.equals(login.getString("user_id", null))) return;
        BackendSync.INSTANCE.sendHeartbeat(getApplicationContext(), "token_refresh");
      }, "fcm-token-sync").start();
    });
  }
  
  private void createNotificationChannel() {
    BookingNotifications.ensureChannel(this);
  }

  private void createCancellationNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.booking_cancellation_voice);
      AudioAttributes audioAttributes = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();
      NotificationChannel channel = new NotificationChannel(
        CANCELLATION_CHANNEL_ID,
        "Urgent booking cancellations",
        NotificationManager.IMPORTANCE_HIGH
      );
      channel.setDescription("Loud cancellation alerts for assigned workers");
      channel.setSound(soundUri, audioAttributes);
      channel.enableVibration(true);
      channel.setVibrationPattern(new long[]{0, 700, 200, 700, 200, 1000});
      channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
      channel.setBypassDnd(true);

      NotificationManager notificationManager = getSystemService(NotificationManager.class);
      if (notificationManager != null) {
        notificationManager.createNotificationChannel(channel);
        Log.d(TAG, "✅ Cancellation notification channel created");
      }
    }
  }

  private void broadcastCancellationToWebView(String bookingId) {
    try {
      getSharedPreferences("worker_prefs", MODE_PRIVATE)
        .edit()
        .putString("pending_cancelled_booking_id", bookingId != null ? bookingId : "")
        .putLong("pending_cancelled_booking_at", System.currentTimeMillis())
        .apply();
      Intent intent = new Intent("BOOKING_CANCELLED_ALERT");
      intent.putExtra("booking_id", bookingId != null ? bookingId : "");
      LocalBroadcastManager.getInstance(this).sendBroadcast(intent);
      Log.d(TAG, "📣 Cancellation broadcast sent to MainActivity");
    } catch (Exception e) {
      Log.e(TAG, "❌ Failed to broadcast cancellation", e);
    }
  }

  private void showPermissionNotification() {
    createNotificationChannel();
    
    Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
    PendingIntent pendingIntent = PendingIntent.getActivity(
      this, 0, intent, PendingIntent.FLAG_IMMUTABLE
    );
    
    NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("⚠️ Overlay Permission Required")
      .setContentText("Enable 'Display over other apps' to receive booking alerts")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent);
    
    NotificationManager notificationManager = getSystemService(NotificationManager.class);
    if (notificationManager != null) {
      notificationManager.notify(NOTIFICATION_ID + 1, builder.build());
    }
  }

  private boolean showBookingNotification(String bookingId, String bookingType) {
    return showBookingNotification(bookingId, bookingType, null);
  }

  private boolean showBookingNotification(String bookingId, String bookingType, Intent offerSource) {
    return BookingNotifications.post(this, bookingId, offerSource);
  }

  private void showCancellationNotification(String bookingId) {
    createCancellationNotificationChannel();

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      Log.w(TAG, "🔕 Cancellation notification not shown: POST_NOTIFICATIONS denied. booking_id=" + bookingId);
      return;
    }

    Intent intent = new Intent(this, MainActivity.class);
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    intent.putExtra("navigate_to", "home");
    intent.putExtra("booking_id", bookingId);
    intent.putExtra("alert_type", "BOOKING_CANCELLED");

    PendingIntent pendingIntent = PendingIntent.getActivity(
      this,
      bookingId != null ? bookingId.hashCode() : NOTIFICATION_ID + 2,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );

    Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.booking_cancellation_voice);
    String lang = null;
    try { lang = getSharedPreferences("CapacitorStorage", MODE_PRIVATE).getString("worker_language", null); } catch (Exception ignored) { }
    NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CANCELLATION_CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle(CancellationSignalRules.noticeTitle(lang))
      .setContentText(CancellationSignalRules.noticeText(lang))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setVibrate(new long[]{0, 700, 200, 700, 200, 1000})
      .setSound(soundUri)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent);

    NotificationManager notificationManager = getSystemService(NotificationManager.class);
    if (notificationManager != null) {
      try {
        notificationManager.notify(bookingId != null ? bookingId.hashCode() : NOTIFICATION_ID + 2, builder.build());
        Log.d(TAG, "✅ Cancellation notification shown. booking_id=" + bookingId);
      } catch (SecurityException e) {
        Log.w(TAG, "🔕 Cancellation notification blocked by Android permission. booking_id=" + bookingId, e);
      }
    }
  }
}
