package app.didisnow.worker;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "OverlayPlugin")
public class OverlayPlugin extends Plugin {

    private static final String TAG = "OverlayPlugin";

    private boolean startSettingsIntent(Intent intent, String label) {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        if (ctx == null) {
            Log.e(TAG, "❌ [intent] no_context label=" + label);
            return false;
        }

        String device = Build.MANUFACTURER + "/" + Build.MODEL + "/api" + Build.VERSION.SDK_INT;
        String action = intent.getAction();
        String data   = intent.getData() != null ? intent.getData().toString() : "null";

        // DO NOT use resolveActivity() here — it always returns null on Android 11+
        // due to package visibility restrictions (API 30+), even for valid Settings intents.
        Log.d(TAG, "[intent] try label=" + label + " action=" + action + " data=" + data + " device=" + device);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        final AtomicBoolean opened = new AtomicBoolean(false);
        final AtomicReference<Throwable> failure = new AtomicReference<>(null);
        final Runnable launch = () -> {
            try {
                if (getActivity() != null && !getActivity().isFinishing()) {
                    getActivity().startActivity(intent);
                } else {
                    ctx.startActivity(intent);
                }
                opened.set(true);
            } catch (Throwable t) {
                failure.set(t);
            }
        };

        if (getActivity() != null && Looper.myLooper() != Looper.getMainLooper()) {
            CountDownLatch latch = new CountDownLatch(1);
            getActivity().runOnUiThread(() -> {
                try {
                    launch.run();
                } finally {
                    latch.countDown();
                }
            });
            try {
                latch.await(1500, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                Log.w(TAG, "[intent] ❌ Interrupted while launching label=" + label + " device=" + device, e);
                return false;
            }
        } else {
            launch.run();
        }

        if (opened.get()) {
            Log.d(TAG, "[intent] ✅ ok label=" + label + " device=" + device);
            return true;
        }

        Throwable error = failure.get();
        if (error instanceof ActivityNotFoundException) {
            Log.w(TAG, "[intent] ❌ ActivityNotFound label=" + label + " device=" + device + " err=" + error.getMessage());
            return false;
        }
        if (error instanceof SecurityException) {
            Log.w(TAG, "[intent] ❌ SecurityException label=" + label + " device=" + device + " err=" + error.getMessage());
            return false;
        }
        if (error != null) {
            Log.w(TAG, "[intent] ❌ Exception label=" + label + " device=" + device + " err=" + error.getClass().getSimpleName() + ":" + error.getMessage());
            return false;
        }

        Log.w(TAG, "[intent] ❌ unknown_failure label=" + label + " device=" + device);
        return false;
    }

    /**
     * Launch the system overlay-permission Settings screen with multiple
     * fallbacks. Some OEMs (Vivo / Xiaomi / Realme) reject the per-package
     * intent and require the global list, and some require FLAG_ACTIVITY_NEW_TASK
     * because Settings launches in a different task.
     *
     * Fallback chain:
     *   1. ACTION_MANAGE_OVERLAY_PERMISSION (per-package URI)
     *   2. ACTION_MANAGE_OVERLAY_PERMISSION (no URI — global list)
     *   3. ACTION_APPLICATION_DETAILS_SETTINGS (worst-case: app info screen)
     */
    private boolean launchOverlaySettings() {
        Context ctx = getActivity() != null ? getActivity() : getContext();
        if (ctx == null) {
            Log.e(TAG, "❌ No context available to launch overlay settings");
            return false;
        }
        String pkg = ctx.getPackageName();
        String mfg = Build.MANUFACTURER + " / " + Build.MODEL + " / API " + Build.VERSION.SDK_INT;
        Log.d(TAG, "📣 Launching overlay settings (device: " + mfg + ", pkg=" + pkg + ")");
        Log.d(TAG, "📣 Attempting ACTION_MANAGE_OVERLAY_PERMISSION intent; Settings.canDrawOverlays(before)=" + Settings.canDrawOverlays(ctx));

        Intent perPackageIntent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + pkg)
        );
        perPackageIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (startSettingsIntent(perPackageIntent, "per-package ACTION_MANAGE_OVERLAY_PERMISSION")) {
            Log.d(TAG, "📣 ACTION_MANAGE_OVERLAY_PERMISSION attempted successfully; waiting for user return to re-check Settings.canDrawOverlays()");
            return true;
        }

        // 2. Global overlay permission list (no data URI)
        try {
            Intent globalIntent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
            globalIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (startSettingsIntent(globalIntent, "global ACTION_MANAGE_OVERLAY_PERMISSION")) {
                return true;
            }
        } catch (Exception e) {
            Log.w(TAG, "⚠️ Global overlay intent build failed: " + e.getMessage());
        }

        // 3. Final fallback: app details so the user can navigate manually
        try {
            Intent detailsIntent = new Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + pkg)
            );
            detailsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (startSettingsIntent(detailsIntent, "ACTION_APPLICATION_DETAILS_SETTINGS")) {
                return true;
            }
        } catch (Exception e) {
            Log.e(TAG, "❌ App details fallback failed: " + e.getMessage(), e);
        }

        Log.e(TAG, "❌ All overlay setting intents failed for manufacturer=" + Build.MANUFACTURER);
        return false;
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Log.d(TAG, "🟢 requestPermission entered");
        try {
            Context ctx = getActivity() != null ? getActivity() : getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                    !Settings.canDrawOverlays(ctx)) {
                boolean opened = launchOverlaySettings();
                JSObject ret = new JSObject()
                        .put("granted", false)
                        .put("opened", opened)
                        .put("manufacturer", Build.MANUFACTURER);
                if (opened) {
                    call.resolve(ret);
                } else {
                    call.reject("Could not open overlay settings on this device");
                }
            } else {
                Log.d(TAG, "✅ Overlay already granted");
                call.resolve(new JSObject().put("granted", true).put("opened", false));
            }
        } catch (Exception e) {
            Log.e(TAG, "❌ requestPermission error", e);
            call.reject("Permission error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        try {
            boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                    || Settings.canDrawOverlays(getContext());
            JSObject ret = new JSObject().put("granted", granted);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Check error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void startForegroundService(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, BookingOverlayService.class);
            intent.putExtra("mode", "idle");
            ctx.startService(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Start service error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopForegroundService(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, BookingOverlayService.class);
            ctx.stopService(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Stop service error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void verifyBookingOffer(PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        final long epoch = NativeAccountLifetime.capture();
        new Thread(() -> {
            try {
                Intent offer = new Intent().putExtra("booking_id", call.getString("bookingId", ""))
                    .putExtra("booking_request_id", call.getString("bookingRequestId", ""));
                String generation = call.getString("generation", "");
                if (!generation.isEmpty()) offer.putExtra("offer_generation", generation);
                String offerId = call.getString("offerId", "");
                if (!offerId.isEmpty()) offer.putExtra("offer_id", offerId);
                boolean valid = OfferTimer.INSTANCE.recover(ctx, offer) && NativeAccountLifetime.current(epoch);
                JSObject result = new JSObject().put("valid", valid);
                if (valid) {
                    result.put("expiresAt", offer.getLongExtra("expires_at", 0L));
                    result.put("generation", offer.getStringExtra("offer_generation"));
                    result.put("remainingMillis", OfferTimer.INSTANCE.remainingSecondsFrom(offer) * 1000L);
                }
                call.resolve(result);
            } catch (Exception ignored) {
                call.resolve(new JSObject().put("valid", false));
            }
        }).start();
    }

    @PluginMethod
    public void showBookingOverlay(PluginCall call) {
        try {
            String bookingJson = call.getString("booking", "{}");
            JSONObject b = new JSONObject(bookingJson);

            Context ctx = getContext();
            Intent intent = new Intent(ctx, BookingOverlayService.class);
            intent.putExtra("mode", "show");
            intent.putExtra("booking_id", b.optString("id", ""));
            intent.putExtra("booking_type", b.optString("booking_type", "instant"));
            intent.putExtra("prealert_sent", b.optBoolean("prealert_sent", false));
            intent.putExtra("scheduled_date", b.optString("scheduled_date", ""));
            intent.putExtra("scheduled_time", b.optString("scheduled_time", ""));
            intent.putExtra("service_type", b.optString("service_type", ""));
            intent.putExtra("customer_name", b.optString("cust_name", ""));
            intent.putExtra("community", b.optString("community", ""));
            intent.putExtra("flat_no", b.optString("flat_no", ""));
            intent.putExtra("building_name", b.optString("building_name", ""));
            intent.putExtra("price_inr", b.optInt("price_inr", 0));
            // Same offer identity + server expiry as the FCM path, so the pop-up
            // countdown shows the real time left and ACKs target this offer.
            String reqId = b.optString("booking_request_id", "");
            if (!reqId.isEmpty()) intent.putExtra("booking_request_id", reqId);
            String committedId = OfferAcceptanceContract.uuidOrNull(b.opt("offer_id"));
            String generation = OfferAcceptanceContract.generationOrNull(b.opt("offer_generation"), committedId != null ? committedId : reqId);
            if (committedId != null) intent.putExtra("offer_id", committedId);
            if (generation != null) intent.putExtra("offer_generation", generation);
            String numericGeneration = b.optString("diagnostic_offer_generation", "");
            if (numericGeneration.matches("[1-9][0-9]*")) intent.putExtra("offer_generation", numericGeneration);
            long expiresAt = b.optLong("expires_at", 0L);
            if (expiresAt > 0L) intent.putExtra("expires_at", expiresAt);
            String ackToken = b.optString("ack_token", "");
            if (!ackToken.isEmpty()) intent.putExtra("ack_token", ackToken);
            intent.putExtra("delivery_retry", b.optBoolean("delivery_retry", false));
            intent.putExtra("actionable", "true");

            NotificationDiagnostics.rememberOffer(ctx, reqId, b.optString("diagnostic_offer_generation", b.optString("offer_generation", "")));
            JSONObject offer = OfferQueue.INSTANCE.offerFromIntent(intent);
            if (offer == null || OfferQueue.INSTANCE.isExpired(offer) ||
                OfferQueue.INSTANCE.isRetired(ctx, offer) || OfferQueue.INSTANCE.isLocallyBusy(ctx) ||
                OfferQueue.INSTANCE.isTaken(ctx, b.optString("id", ""))) {
                call.resolve();
                return;
            }

            boolean trayPosted = BookingNotifications.post(ctx, b.optString("id", ""), intent);
            NotificationDiagnostics.record(ctx, "tray_notification_posted", b.optString("id", ""), reqId, trayPosted ? "posted" : "blocked");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
                // Start from the resumed Activity, not a background Service.
                if (getActivity() != null && MainActivity.canOpenBookingActivity(ctx)) {
                    Intent activityIntent = new Intent(getActivity(), BookingAlertActivity.class);
                    activityIntent.putExtras(intent);
                    getActivity().runOnUiThread(() -> {
                        try {
                            if (!MainActivity.canOpenBookingActivity(ctx)) { call.resolve(); return; }
                            getActivity().startActivity(activityIntent);
                            call.resolve();
                        } catch (Exception e) { call.reject("Show booking error: " + e.getMessage()); }
                    });
                } else {
                    call.resolve(); // Background: tray tap is the supported path.
                }
            } else {
                NotificationDiagnostics.record(ctx, "popup_requested", b.optString("id", ""), reqId, "overlay");
                ctx.startService(intent);
                call.resolve();
            }
        } catch (Exception e) {
            call.reject("Show overlay error: " + e.getMessage());
        }
    }

    /**
     * Device-wide single-flight Accept claim shared with the in-app card (JS).
     * Same OfferQueue claim the pop-up and full-screen alert use, so only one
     * Accept request per booking can run on this phone. Server stays authoritative.
     */
    @PluginMethod
    public void claimAcceptance(PluginCall call) {
        String bookingId = call.getString("bookingId", "");
        JSObject ret = new JSObject();
        if (bookingId == null || bookingId.isEmpty()) {
            ret.put("claimed", false);
            call.resolve(ret);
            return;
        }
        boolean claimed = OfferQueue.INSTANCE.beginAcceptance(getContext(), bookingId);
        ret.put("claimed", claimed);
        call.resolve(ret);
    }

    @PluginMethod
    public void releaseAcceptance(PluginCall call) {
        String bookingId = call.getString("bookingId", "");
        Boolean accepted = call.getBoolean("accepted", false);
        if (bookingId != null && !bookingId.isEmpty()) {
            if (Boolean.TRUE.equals(accepted)) {
                OfferQueue.INSTANCE.markAcceptedByMe(getContext(), bookingId);
            }
            OfferQueue.INSTANCE.endAcceptance(getContext(), bookingId);
        }
        call.resolve();
    }

    /**
     * The server says this booking ended for this worker (completed / cancelled /
     * no longer assigned). Releases ONLY the phone's local alert suppression for
     * the matching accepted booking. Never contacts the backend, never changes
     * the assignment or dispatch eligibility.
     */
    @PluginMethod
    public void showConfirmedCancellation(PluginCall call) {
        final String id = NativeEventScript.safeId(call.getString("bookingId"));
        if (id.isEmpty()) { call.reject("Invalid booking"); return; }
        new Thread(() -> {
            ConfirmedCancellation.Verified verified = ConfirmedCancellation.verify(getContext(), id);
            new android.os.Handler(Looper.getMainLooper()).post(() -> {
                boolean handled = verified != null && ConfirmedCancellation.present(getActivity() != null ? getActivity() : getContext(), verified);
                JSObject reply = new JSObject(); reply.put("handled", handled); call.resolve(reply);
            });
        }).start();
    }

    @PluginMethod
    public void releaseEndedBooking(PluginCall call) {
        String bookingId = call.getString("bookingId", "");
        if (bookingId != null && !bookingId.isEmpty()) {
            OfferQueue.INSTANCE.releaseEndedBooking(getContext(), bookingId);
        }
        call.resolve();
    }

    @PluginMethod
    public void hideOverlay(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, BookingOverlayService.class);
            intent.putExtra("mode", "hide");
            ctx.startService(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Hide overlay error: " + e.getMessage());
        }
    }

    /**
     * Invalidate ONE booking offer because the backend assigned it to another
     * worker. Stops that offer's countdown, closes its popup, removes it from
     * the FIFO queue and cancels its tray notification. Unrelated offers are
     * untouched. Backend acceptance remains authoritative.
     */
    @PluginMethod
    public void cancelBookingOffer(PluginCall call) {
        try {
            String bookingId = call.getString("bookingId", "");
            String requestId = call.getString("bookingRequestId", null);
            if (bookingId == null || bookingId.isEmpty()) {
                call.reject("bookingId is required");
                return;
            }
            Context ctx = getContext();
            Intent intent = new Intent(ctx, BookingOverlayService.class);
            intent.putExtra("mode", "cancel_offer");
            intent.putExtra("booking_id", bookingId);
            if (requestId != null && !requestId.isEmpty()) {
                intent.putExtra("booking_request_id", requestId);
            }
            ctx.startService(intent);
            Log.d(TAG, "🚫 cancelBookingOffer dispatched for " + bookingId);
            call.resolve();
        } catch (Exception e) {
            call.reject("Cancel offer error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void retireBookingOffer(PluginCall call) {
        String bookingId = call.getString("bookingId", "");
        Long deadline = call.getLong("expiresAt", 0L);
        if (bookingId == null || bookingId.isEmpty() || deadline == null || deadline <= 0L) {
            call.reject("bookingId and authoritative expiry are required");
            return;
        }
        Context ctx = getContext();
        OfferQueue.INSTANCE.retireGeneration(ctx, bookingId, deadline);
        Intent ended = new Intent("DIDI_OFFER_RETIRED").putExtra("booking_id", bookingId).putExtra("expires_at", deadline.longValue());
        androidx.localbroadcastmanager.content.LocalBroadcastManager.getInstance(ctx).sendBroadcast(ended);
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Log.d(TAG, "🟢 openOverlaySettings entered");
        boolean opened = launchOverlaySettings();
        if (opened) {
            call.resolve(new JSObject().put("opened", true).put("manufacturer", Build.MANUFACTURER));
        } else {
            call.reject("Could not open overlay settings on this device");
        }
    }

    /**
     * Real state of the "booking_alerts" channel (read-only, never changes it).
     * appEnabled=false → whole app blocked; blocked → channel importance NONE;
     * silent → importance below HIGH or no sound. missing → channel not created yet.
     */
    @PluginMethod
    public void getBookingChannelStatus(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context ctx = getContext();
            android.app.NotificationManager nm =
                (android.app.NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            boolean appEnabled = androidx.core.app.NotificationManagerCompat.from(ctx).areNotificationsEnabled();
            res.put("appEnabled", appEnabled);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || nm == null) {
                res.put("supported", false);
                call.resolve(res);
                return;
            }
            res.put("supported", true);
            android.app.NotificationChannel ch = nm.getNotificationChannel("booking_alerts");
            if (ch == null) {
                res.put("missing", true);
                call.resolve(res);
                return;
            }
            int imp = ch.getImportance();
            res.put("missing", false);
            res.put("importance", imp);
            res.put("blocked", imp == android.app.NotificationManager.IMPORTANCE_NONE);
            res.put("soundOn", ch.getSound() != null);
            res.put("silent", imp < android.app.NotificationManager.IMPORTANCE_HIGH || ch.getSound() == null);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Channel status error: " + e.getMessage());
        }
    }

    /** Opens the booking channel's own Settings page (falls back to app notification settings). */
    @PluginMethod
    public void openBookingChannelSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent i;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                i = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                i.putExtra(Settings.EXTRA_CHANNEL_ID, "booking_alerts");
            } else {
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            try {
                Intent f = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
                f.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(f);
                call.resolve(new JSObject().put("opened", true).put("fallback", true));
            } catch (Exception e2) {
                call.reject("Could not open channel settings");
            }
        }
    }
}
