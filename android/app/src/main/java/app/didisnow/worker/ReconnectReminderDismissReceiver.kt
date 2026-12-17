package app.didisnow.worker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Explicit, non-exported delete intent. Never routes through booking receivers. */
class ReconnectReminderDismissReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = NativeEventScript.safeId(intent.getStringExtra("reconnect_reminder_id"))
        val owner = context.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE).getString("user_id", null)
        if (id.isNotEmpty() && owner != null && owner == intent.getStringExtra("reconnect_owner"))
            ReconnectReminderLifecycle.enqueue(context.applicationContext, id, "notification_dismissed")
    }
}
