package app.didisnow.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * PAYOUT_SUCCESS is shown only here (foreground and background), once per payout id.
 * Own channel; never touches OfferQueue, overlays, booking ACKs or Start OTP alarms.
 */
object PayoutSuccessNotifier {
    private const val CHANNEL = "payout_updates"
    private const val DEDUP = "payout_success_dedup"
    private const val MAX_IDS = 200

    /** True when the message was PAYOUT_SUCCESS (handled or ignored) — caller must stop. */
    @JvmStatic
    fun handle(ctx: Context, data: Map<String, String>): Boolean {
        if (!PayoutSuccessRules.isType(data)) return false
        val p = PayoutSuccessRules.parse(data) ?: run { WorkerLog.add(ctx, "PAYOUT", "ignored — malformed"); return true }
        val prefs = ctx.applicationContext.getSharedPreferences(DEDUP, Context.MODE_PRIVATE)
        synchronized(this) {
            if (prefs.contains(p.payoutId)) { WorkerLog.add(ctx, "PAYOUT", "duplicate ignored"); return true }
            val edit = prefs.edit().putLong(p.payoutId, System.currentTimeMillis())
            val all = prefs.all
            if (all.size >= MAX_IDS) all.entries.sortedBy { (it.value as? Long) ?: 0L }.take(all.size - MAX_IDS + 1).forEach { edit.remove(it.key) }
            edit.commit()
        }
        show(ctx, p)
        return true
    }

    private fun language(ctx: Context): String =
        ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")
            ?.takeIf { it == "hi" || it == "te" } ?: "en"

    private fun show(ctx: Context, p: PayoutSuccessRules.Payout) {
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
                putExtra("navigate_to", "payouts")
                putExtra("payout_id", p.payoutId)
            }
            val pi = PendingIntent.getActivity(ctx, p.payoutId.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val body = PayoutSuccessRules.body(p, lang)
            val n = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(PayoutSuccessRules.title(lang))
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build()
            nm.notify("payout", p.payoutId.hashCode(), n)
            WorkerLog.add(ctx, "PAYOUT", "shown")
        } catch (e: Exception) { WorkerLog.add(ctx, "PAYOUT", "show failed: ${e.javaClass.simpleName}") }
    }
}
