package app.didisnow.worker;

import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;

@CapacitorPlugin(name = "AuthBridge")
public class AuthBridge extends Plugin {
    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        try {
            android.content.Intent intent;
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                intent = new android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            } else {
                intent = new android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("notification_settings_unavailable");
        }
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("worker_prefs", android.content.Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void saveToken(PluginCall call) {
        String token = call.getString("token", null);
        JSObject ret = new JSObject();
        if (token == null || token.isEmpty()) {
            call.reject("missing token");
            return;
        }
        
        // Use commit() instead of apply() for SYNCHRONOUS write
        // This ensures JWT is written to disk immediately
        boolean success = prefs().edit().putString("supabase_jwt", token).commit();
        
        if (success) {
            // Verify it was saved by reading it back
            String savedToken = prefs().getString("supabase_jwt", null);
            if (token.equals(savedToken)) {
                android.util.Log.d("AuthBridge", "✅ JWT token saved and verified");
                ret.put("ok", true);
                call.resolve(ret);
            } else {
                android.util.Log.e("AuthBridge", "❌ JWT verification failed after save!");
                call.reject("verification_failed");
            }
        } else {
            android.util.Log.e("AuthBridge", "❌ Failed to commit JWT to SharedPreferences");
            call.reject("commit_failed");
        }
    }

    @PluginMethod
    public void getToken(PluginCall call) {
        String token = prefs().getString("supabase_jwt", null);
        JSObject ret = new JSObject();
        ret.put("token", token);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearToken(PluginCall call) {
        synchronized (NativeAccountLifetime.LOCK) {
            NativeAccountLifetime.invalidate();
            boolean success = prefs().edit()
                .remove("supabase_jwt")
                .remove("user_id")
                .remove("last_known_fcm_token")
                .putBoolean("is_logged_in", false)
                .remove("pending_fcm_token")
                .remove("pending_fcm_token_timestamp")
                .commit();
            getContext().getSharedPreferences("CapacitorStorage", android.content.Context.MODE_PRIVATE).edit()
                .remove("didi_session").remove("didi-worker-session").commit();
            // Worker-scoped ACK state (incl. signed ack_tokens) must not survive logout/account switch.
            try { AckQueue.INSTANCE.clear(getContext()); } catch (Exception ignored) {}
            try { OfferQueue.INSTANCE.clearAll(getContext(), "logout"); } catch (Exception ignored) {}
            try { androidx.work.WorkManager.getInstance(getContext()).cancelUniqueWork(AckRetryWorker.UNIQUE_NAME); } catch (Exception ignored) {}
            // Remove only financial notifications on logout; never cancel booking/OTP notifications.
            try { PayoutSuccessNotifier.clearVisible(getContext()); } catch (Exception ignored) {}
            try { ReconnectReminderNotifier.clearVisible(getContext()); } catch (Exception ignored) {}
            if (success) {
                android.util.Log.d("AuthBridge", "🗑️ Cleared JWT + pending FCM token");
            } else {
                android.util.Log.e("AuthBridge", "❌ Failed to clear tokens");
            }
            JSObject ret = new JSObject();
            ret.put("ok", success);
            call.resolve(ret);
        }
    }
    /**
     * Returns the pending FCM token saved natively by MyFirebaseService.onNewToken().
     * JS layer calls this on app start to sync token to backend when session is available.
     */
    @PluginMethod
    public void getPendingFCMToken(PluginCall call) {
        String token = prefs().getString("pending_fcm_token", null);
        long timestamp = prefs().getLong("pending_fcm_token_timestamp", 0);
        JSObject ret = new JSObject();
        ret.put("token", token);
        ret.put("timestamp", timestamp);
        call.resolve(ret);
    }

    /**
     * Returns the phone's CURRENT FCM token straight from Firebase (not the
     * pending copy, which is cleared after a sync). Used by the notification
     * health check to compare against the server-registered token.
     * The token value is never logged.
     */
    @PluginMethod
    public void getCurrentFCMToken(PluginCall call) {
        try {
            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(task -> {
                    if (task.isSuccessful() && task.getResult() != null && !task.getResult().isEmpty()) {
                        JSObject ret = new JSObject();
                        ret.put("token", task.getResult());
                        call.resolve(ret);
                    } else {
                        call.reject("token_unavailable");
                    }
                });
        } catch (Exception e) {
            call.reject("token_unavailable");
        }
    }

    /**
     * Clears only the pending FCM token after successful sync to backend.
     * Does NOT clear the JWT token.
     */
    @PluginMethod
    public void clearPendingFCMToken(PluginCall call) {
        synchronized (NativeAccountLifetime.LOCK) {
        String expected = call.getString("expectedToken", null);
        if (expected != null && !expected.equals(prefs().getString("pending_fcm_token", null))) {
            JSObject ret = new JSObject(); ret.put("ok", true); call.resolve(ret); return;
        }
        boolean success = prefs().edit()
            .remove("pending_fcm_token")
            .remove("pending_fcm_token_timestamp")
            .commit();
        JSObject ret = new JSObject();
        ret.put("ok", success);
        call.resolve(ret);
        }
    }

    @PluginMethod
    public void getInstallationId(PluginCall call) {
        JSObject ret = new JSObject(); ret.put("id", ReconnectReminderLifecycle.installationId(getContext())); call.resolve(ret);
    }
    @PluginMethod
    public void confirmForegroundOpen(PluginCall call) {
        android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(android.content.Context.POWER_SERVICE);
        android.app.KeyguardManager km = (android.app.KeyguardManager) getContext().getSystemService(android.content.Context.KEYGUARD_SERVICE);
        boolean visible = MainActivity.appStateForDiagnostics().equals("foreground") && getActivity() != null
            && getActivity().hasWindowFocus() && pm.isInteractive() && !km.isKeyguardLocked();
        if (visible) ReconnectReminderNotifier.confirmWebOpen(getActivity());
        JSObject ret = new JSObject(); ret.put("foreground", visible); ret.put("observedAt", System.currentTimeMillis()); call.resolve(ret);
    }
    @PluginMethod
    public void recordFcmSynchronized(PluginCall call) {
        ReconnectReminderNotifier.tokenSynchronized(getContext()); call.resolve();
    }

    /**
     * Persists the worker's user_id (Firebase UID) so background components
     * (BootReceiver, FcmBootSyncWorker, MyFirebaseService) can ping the backend
     * even when the JS layer is not running.
     */
    @PluginMethod
    public void saveUserId(PluginCall call) {
        synchronized (NativeAccountLifetime.LOCK) {
            String userId = call.getString("userId", null);
            JSObject ret = new JSObject();
            if (userId == null || userId.isEmpty()) {
                NativeAccountLifetime.invalidate();
                prefs().edit().remove("user_id").commit();
                ret.put("ok", true);
                ret.put("cleared", true);
                call.resolve(ret);
                return;
            }
            try {
                String raw = getContext().getSharedPreferences("CapacitorStorage", android.content.Context.MODE_PRIVATE).getString("didi-worker-session", null);
                org.json.JSONObject session = raw == null ? null : new org.json.JSONObject(raw);
                org.json.JSONObject user = session == null ? null : session.optJSONObject("user");
                if (user == null || !userId.equals(user.optString("id"))) { call.reject("obsolete_account"); return; }
            } catch (Exception ignored) { call.reject("obsolete_account"); return; }
            if (!userId.equals(prefs().getString("user_id", null))) NativeAccountLifetime.invalidate();
            boolean ok = prefs().edit().putString("user_id", userId).commit();
            ret.put("ok", ok);
            call.resolve(ret);
        }
    }
    @PluginMethod
    public void getUserId(PluginCall call) {
        String userId = prefs().getString("user_id", null);
        JSObject ret = new JSObject();
        ret.put("userId", userId);
        call.resolve(ret);
    }

    /** Returns the persisted ring-buffer log (JSON array string). */
    @PluginMethod
    public void readWorkerLog(PluginCall call) {
        String json = WorkerLog.INSTANCE.read(getContext());
        JSObject ret = new JSObject();
        ret.put("log", json);
        call.resolve(ret);
    }

    /** Diagnostic snapshot for the AuthDebug screen. */
    @PluginMethod
    public void getDiagnostics(PluginCall call) {
        SharedPreferences p = prefs();
        JSObject ret = new JSObject();
        ret.put("userId", p.getString("user_id", null));
        ret.put("isLoggedIn", p.getBoolean("is_logged_in", false));
        ret.put("isAvailable", p.getBoolean("is_available", false));
        ret.put("pendingFcmToken", p.getString("pending_fcm_token", null));
        ret.put("pendingFcmTokenAt", p.getLong("pending_fcm_token_timestamp", 0L));
        ret.put("manufacturer", android.os.Build.MANUFACTURER);
        ret.put("model", android.os.Build.MODEL);
        ret.put("androidVersion", android.os.Build.VERSION.RELEASE);
        try {
            android.os.PowerManager pm = (android.os.PowerManager)
                getContext().getSystemService(android.content.Context.POWER_SERVICE);
            ret.put(
                "ignoringBatteryOptimizations",
                pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName())
            );
        } catch (Exception e) {
            ret.put("ignoringBatteryOptimizations", false);
        }
        try {
            boolean notifEnabled = androidx.core.app.NotificationManagerCompat
                .from(getContext()).areNotificationsEnabled();
            ret.put("notificationsEnabled", notifEnabled);
        } catch (Exception e) {
            ret.put("notificationsEnabled", false);
        }
        call.resolve(ret);
    }
}
