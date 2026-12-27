package app.didisnow.worker;

import android.app.Application;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;

/** One launch boundary before activities, FCM or boot workers can restore old identity. */
public class FreshWorkerApplication extends Application {
    private static final String MARKER = "fresh_worker_launch_v1";

    @Override public void onCreate() {
        super.onCreate();
        prepare(this);
    }

    static void prepare(Context context) {
        synchronized (NativeAccountLifetime.LOCK) {
            SharedPreferences launch = context.getSharedPreferences(MARKER, Context.MODE_PRIVATE);
            if (launch.getBoolean("ready", false)) return;
            NativeAccountLifetime.invalidate();
            // Firebase's own installation/token store is deliberately not touched.
            for (String name : new String[] { "worker_prefs", "booking_offer_queue", "worker_ack_queue",
                    "pending_auth_calls", "start_otp_alarm_v2", "NOTIFICATION_STORE", "didi_live_update_prefs" }) {
                requireCommit(context.getSharedPreferences(name, Context.MODE_PRIVATE).edit().clear().commit());
            }
            requireCommit(context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).edit()
                    .remove("didi_session").remove("didi-worker-session")
                    .remove("sb-paywwbuqycovjopryele-auth-token").commit());
            // The packaged corrected app, never an older downloaded web bundle, opens first.
            requireCommit(context.getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE).edit()
                    .remove("serverBasePath").commit());
            NotificationManager notifications = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (notifications != null) notifications.cancelAll();
            // Last write: partial cleanup is retried rather than reusing old credentials.
            requireCommit(launch.edit().putBoolean("ready", true).commit());
        }
    }

    private static void requireCommit(boolean committed) {
        if (!committed) throw new IllegalStateException("Fresh Worker launch storage unavailable");
    }
}