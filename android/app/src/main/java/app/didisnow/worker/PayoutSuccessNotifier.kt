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
 * Admin payout events are shown only here when the app receives them; one card per payout
 * (later events replace it). Never uses the booking overlay, ringtone or alarm.
 * Own channel; never touches OfferQueue, overlays, booking ACKs or Start OTP alarms.
 */
object PayoutSuccessNotifier {
    private const val CHANNEL = "payout_updates"
    private const val DEDUP = "payout_success_dedup"
    private const val MAX_IDS = 1000

    /**
     * True for any Admin payout event (shown or safely ignored) — caller must stop.
     * Success alerts (PAYOUT_SUCCESS / DAILY_SUCCESS / PAYOUT_RECOVERED) show once per payout;
     * other events once per payout+event+attempt, and never after that payout's success alert.
     */
    @JvmStatic
    fun handle(ctx: Context, data: Map<String, String>): Boolean {
        val type = PayoutEventRules.type(data) ?: if (PayoutSuccessRules.isType(data)) PayoutSuccessRules.TYPE else return false
        if (!PayoutEventRules.current(data, System.currentTimeMillis())) return true
        val worker = PayoutNotificationAccount.ownWorker(ctx)
        if (!PayoutEventRules.forWorker(data, worker)) return true
        androidx.localbroadcastmanager.content.LocalBroadcastManager.getInstance(ctx).sendBroadcast(Intent("PAYOUT_UPDATED"))
        val id = PayoutEventRules.payoutId(data) ?: worker ?: return true
        val key = PayoutEventRules.dedupeKey(data) ?: run { WorkerLog.add(ctx, "PAYOUT", "ignored — malformed"); return true }
        val scopedKey = "$worker|$key"
        val lang = language(ctx)
        val text: Array<String> = PayoutEventRules.text(data, lang)
            ?: if (PayoutEventRules.isSuccess(type)) PayoutSuccessRules.parse(data)?.let { arrayOf(PayoutSuccessRules.title(lang), PayoutSuccessRules.body(it, lang)) }
                ?: run { WorkerLog.add(ctx, "PAYOUT", "ignored — malformed"); return true }
            else if (type == "BANK_REGISTERED") arrayOf(BankRegisteredRules.title(lang), BankRegisteredRules.body(lang))
            else run { WorkerLog.add(ctx, "PAYOUT", "ignored — no text"); return true }
        val prefs = ctx.applicationContext.getSharedPreferences(DEDUP, Context.MODE_PRIVATE)
        synchronized(this) {
            // Bare payout id = success already shown by an earlier app version.
            val successShown = prefs.contains("$worker|${PayoutEventRules.successKey(id)}") || prefs.contains(PayoutEventRules.successKey(id)) || prefs.contains(id)
            val orderKey = "$worker|order|$id"
            val prior = try { org.json.JSONObject(prefs.getString(orderKey, "{}") ?: "{}") } catch (_: Exception) { org.json.JSONObject() }
            if (prefs.contains(scopedKey) || prefs.contains(key) || (successShown && PayoutEventRules.blockedAfterSuccess(type))) return true
            if (prior.has("attempt") && !PayoutEventRules.newer(data, prior.optInt("attempt"), prior.optLong("at"), prior.optInt("rank"))) return true
            // Check again after identity resolution; only commit the receipt after a successful display.
            if (!PayoutEventRules.current(data, System.currentTimeMillis()) || !show(ctx, id, text[0], text[1], type)) return true
            val edit = prefs.edit().putLong(scopedKey, System.currentTimeMillis())
            if (PayoutEventRules.payoutId(data) != null) edit.putString(orderKey, org.json.JSONObject().apply {
                put("attempt", PayoutEventRules.attempt(data)); put("at", PayoutEventRules.eventAt(data)); put("rank", PayoutEventRules.rank(data))
            }.toString())
            val all = prefs.all
            if (all.size >= MAX_IDS) all.entries.sortedBy { (it.value as? Long) ?: 0L }.take(all.size - MAX_IDS + 1).forEach { edit.remove(it.key) }
            edit.commit()
        }
        return true
    }

    private fun language(ctx: Context): String =
        ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")
            ?.takeIf { it == "hi" || it == "te" } ?: "en"

    private fun show(ctx: Context, payoutId: String, title: String, body: String, type: String): Boolean {
        try {
            if (!ctx.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE).contains("supabase_jwt")) return false
            val nm = NotificationManagerCompat.from(ctx)
            if (!nm.areNotificationsEnabled()) return false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                    .createNotificationChannel(NotificationChannel(CHANNEL, "Payouts", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = Intent(ctx, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("navigate_to", if (type == "BANK_REGISTERED" || type == "BANK_REGISTRATION_REQUIRED") "account-details" else "payout_history")
                putExtra("payout_id", payoutId)
            }
            val pi = PendingIntent.getActivity(ctx, payoutId.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setOnlyAlertOnce(!PayoutEventRules.isSuccess(type))
                .setAutoCancel(true)
                .build()
            nm.notify("payout", payoutId.hashCode(), n)
            WorkerLog.add(ctx, "PAYOUT", "shown")
            return true
        } catch (e: SecurityException) { WorkerLog.add(ctx, "PAYOUT", "notification permission denied"); return false
        } catch (e: Exception) { WorkerLog.add(ctx, "PAYOUT", "show failed: ${e.javaClass.simpleName}"); return false }
    }

    @JvmStatic fun clearVisible(ctx: Context) {
        synchronized(this) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
            val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.activeNotifications.filter { it.tag == "payout" || it.tag == "bank_registered" }.forEach { manager.cancel(it.tag, it.id) }
        }
    }
}
