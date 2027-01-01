package app.didisnow.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Native-only BANK_REGISTERED display; JS refreshes screens and never repeats it. */
object BankRegisteredNotifier {
    private const val CHANNEL = "payout_updates"
    private const val DEDUP = "bank_registered_dedup"

    /** True for BANK_REGISTERED (shown or safely ignored); caller must stop booking routing. */
    @JvmStatic
    fun handle(ctx: Context, data: Map<String, String>): Boolean {
        if (!BankRegisteredRules.isType(data)) return false
        val key = BankRegisteredRules.dedupeKey(data) ?: run {
            WorkerLog.add(ctx, "PAYOUT", "bank registration ignored — malformed")
            return true
        }
        val now = System.currentTimeMillis()
        val prefs = ctx.applicationContext.getSharedPreferences(DEDUP, Context.MODE_PRIVATE)
        synchronized(this) {
            if (!BankRegisteredRules.shouldShow(prefs.getLong(key, 0L), now)) return true
            prefs.edit().putLong(key, now).commit()
        }
        show(ctx, key)
        return true
    }

    private fun language(ctx: Context): String =
        ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")
            ?.takeIf { it == "hi" || it == "te" } ?: "en"

    private fun show(ctx: Context, key: String) {
        try {
            val nm = NotificationManagerCompat.from(ctx)
            if (!nm.areNotificationsEnabled()) return
            val lang = language(ctx)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                    .createNotificationChannel(NotificationChannel(CHANNEL, "Payouts", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = Intent(ctx, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("navigate_to", "account-details")
            }
            val pi = PendingIntent.getActivity(ctx, key.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val body = BankRegisteredRules.body(lang)
            val notification = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(BankRegisteredRules.title(lang))
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build()
            nm.notify("bank_registered", key.hashCode(), notification)
            WorkerLog.add(ctx, "PAYOUT", "bank registration shown")
        } catch (e: SecurityException) {
            WorkerLog.add(ctx, "PAYOUT", "bank registration permission denied")
        } catch (e: Exception) {
            WorkerLog.add(ctx, "PAYOUT", "bank registration show failed: ${e.javaClass.simpleName}")
        }
    }
}
