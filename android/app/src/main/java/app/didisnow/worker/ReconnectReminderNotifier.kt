package app.didisnow.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/**
 * "Stay Connected" inactivity reminder. Own channel and own overlay; never uses OfferQueue,
 * booking ACKs, ringtone/alarm or dispatch. Booking offers and OTP alarms always win: while one
 * is live the reminder is skipped (server may resend after its cooldown) and an open reminder
 * overlay is removed as soon as a booking arrives.
 */
object ReconnectReminderNotifier {
    private const val CHANNEL = "reconnect_reminder"
    private const val TAG = "reconnect_reminder"
    private const val DEDUP = "reconnect_reminder_dedup"
    private const val MAX_IDS = 200
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var overlay: View? = null

    private const val OPEN_PREFS = "reconnect_reminder_open"
    private const val KEY_LAST_OPEN = "last_verified_open_ms"
    private const val REPORT_URL = "https://paywwbuqycovjopryele.supabase.co/rest/v1/rpc/report_reconnect_reminder_event"
    /** Bumped on logout: a verification started before it can never present afterwards. */
    private val accountEpoch = java.util.concurrent.atomic.AtomicLong(0)
    @Volatile private var lastBookingYieldAt = 0L

    /** Genuine foreground open (MainActivity resumed on screen). Never called from FCM/heartbeat/token code. */
    @JvmStatic fun recordVerifiedOpen(ctx: Context) {
        ctx.applicationContext.getSharedPreferences(OPEN_PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_LAST_OPEN, System.currentTimeMillis()).apply()
        main.post { removeOverlay(ctx.applicationContext) }
    }

    private fun lastOpen(ctx: Context) = ctx.getSharedPreferences(OPEN_PREFS, Context.MODE_PRIVATE).getLong(KEY_LAST_OPEN, 0L)

    /**
     * True when the message is a reminder (handled or safely ignored) — caller must stop routing.
     * Returns immediately: identity lookup and server verification run on their own thread so
     * booking messages behind this one are never delayed.
     */
    @JvmStatic
    fun handle(ctx: Context, data: Map<String, String>): Boolean {
        if (!ReconnectReminderRules.isType(data)) return false
        val app = ctx.applicationContext
        if (!ReconnectReminderRules.ENABLED) { WorkerLog.add(app, "RECONNECT", "ignored — switch off"); return true }
        val startedAt = System.currentTimeMillis()
        if (!ReconnectReminderRules.valid(data, data["worker_id"], startedAt)) { WorkerLog.add(app, "RECONNECT", "ignored — malformed or expired"); return true }
        val id = ReconnectReminderRules.reminderId(data) ?: return true
        val sentAt = ReconnectReminderRules.date(data["sent_at"])
        val expires = ReconnectReminderRules.expiresAt(data)
        val epoch = accountEpoch.get()
        val copy = HashMap(data)
        Thread { verifyAndPresent(app, copy, id, sentAt, expires, epoch, startedAt) }.start()
        return true
    }

    private fun verifyAndPresent(app: Context, data: Map<String, String>, id: String, sentAt: Long, expires: Long, epoch: Long, startedAt: Long) {
        val worker = PayoutNotificationAccount.ownWorker(app)
        if (!ReconnectReminderRules.valid(data, worker, System.currentTimeMillis())) { WorkerLog.add(app, "RECONNECT", "ignored — other account, no login or expired"); return }
        val prefs = app.getSharedPreferences(DEDUP, Context.MODE_PRIVATE)
        val key = "$worker|$id"
        synchronized(this) { if (prefs.contains(key)) { WorkerLog.add(app, "RECONNECT", "ignored — duplicate"); return }; prefs.edit().putLong(key, System.currentTimeMillis()).apply(); trim(prefs) }
        // Genuine receipt is recorded even when nothing is shown; the reply is the display verdict.
        val verdict = postVerdict(app, id)
        // Identity re-check right before presenting (logout or account switch during the call).
        val stillSame = accountEpoch.get() == epoch && PayoutNotificationAccount.ownWorker(app)?.equals(worker, ignoreCase = true) == true
        main.post {
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(app)
            val outcome = ReconnectReminderRules.decide(System.currentTimeMillis(), expires, sentAt, stillSame && accountEpoch.get() == epoch,
                lastBookingYieldAt, startedAt, OfferQueue.hasLiveOffer(app), OfferQueue.isLocallyBusy(app), OfferQueue.hasAcceptedBooking(app),
                StartOtpAlarmEngine.hasPendingRows(app), CancellationVoicePlugin.isSpeakingOtp(), lastOpen(app), verdict,
                canOverlay, NotificationManagerCompat.from(app).areNotificationsEnabled())
            if (outcome != ReconnectReminderRules.Outcome.DISPLAY) {
                WorkerLog.add(app, "RECONNECT", "not shown — ${outcome.name.lowercase()}")
                ReconnectReminderRules.reportFor(outcome)?.let { report(app, id, it) }
                return@post
            }
            val text = ReconnectReminderRules.text(language(app))
            val shown = if (canOverlay) showOverlay(app, id, text, expires) || showNotification(app, id, text, expires) else showNotification(app, id, text, expires)
            if (!shown) report(app, id, "failed")
        }
    }

    private fun trim(prefs: android.content.SharedPreferences) {
        val all = prefs.all
        if (all.size <= MAX_IDS) return
        val edit = prefs.edit()
        all.entries.sortedBy { (it.value as? Long) ?: 0L }.take(all.size - MAX_IDS).forEach { edit.remove(it.key) }
        edit.apply()
    }

    /** device_received with the worker's own login; any failure → UNVERIFIED (reminder suppressed). */
    private fun postVerdict(ctx: Context, id: String): ReconnectReminderRules.Verdict = try {
        val body = JSONObject().put("_reminder_id", id).put("_event", "device_received")
        var jwt = BackendSync.freshSessionJwt(ctx)
        if (jwt == null) ReconnectReminderRules.Verdict.UNVERIFIED else {
            var r = rpc(jwt, body)
            if (r.first == 401) { jwt = BackendSync.freshSessionJwt(ctx, forceRefresh = true); if (jwt != null) r = rpc(jwt, body) }
            ReconnectReminderRules.verdict(r.first, r.second)
        }
    } catch (_: Exception) { ReconnectReminderRules.Verdict.UNVERIFIED }

    private fun rpc(jwt: String, body: JSONObject): Pair<Int, String> {
        val c = (java.net.URL(REPORT_URL).openConnection() as java.net.HttpURLConnection).apply {
            requestMethod = "POST"; connectTimeout = 8_000; readTimeout = 8_000; doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("apikey", BackendSync.ANON_KEY_PUBLIC)
            setRequestProperty("Authorization", "Bearer $jwt")
        }
        return try {
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            code to ((if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: "")
        } catch (_: Exception) { -1 to "" } finally { c.disconnect() }
    }

    /** Called whenever a booking offer/OTP alert is about to show: reminders yield immediately. */
    @JvmStatic fun yieldToBooking(ctx: Context) {
        lastBookingYieldAt = System.currentTimeMillis()
        main.post { removeOverlay(ctx.applicationContext) }
    }

    private fun showOverlay(ctx: Context, id: String, t: Array<String>, expires: Long): Boolean = try {
        removeOverlay(ctx)
        val wm = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val d = ctx.resources.displayMetrics.density
        val box = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#B91C1C"))
            setPadding((24 * d).toInt(), (32 * d).toInt(), (24 * d).toInt(), (24 * d).toInt())
        }
        box.addView(TextView(ctx).apply { text = t[0]; textSize = 24f; setTextColor(Color.WHITE); gravity = Gravity.CENTER })
        box.addView(TextView(ctx).apply { text = t[1]; textSize = 16f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setPadding(0, (12 * d).toInt(), 0, (24 * d).toInt()) })
        box.addView(Button(ctx).apply { text = t[2]; textSize = 18f; setBackgroundColor(Color.parseColor("#16A34A")); setTextColor(Color.WHITE); setOnClickListener { open(ctx, id) } })
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else { @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE }
        val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT, type,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT).apply { gravity = Gravity.CENTER }
        wm.addView(box, lp)
        overlay = box
        main.postDelayed({ if (overlay === box) { removeOverlay(ctx); report(ctx, id, "expired") } }, (expires - System.currentTimeMillis()).coerceIn(1_000L, ReconnectReminderRules.MAX_AGE_MS))
        report(ctx, id, "overlay_displayed"); true
    } catch (e: Exception) { WorkerLog.add(ctx, "RECONNECT", "overlay failed: ${e.javaClass.simpleName}"); false }

    private fun removeOverlay(ctx: Context) {
        val v = overlay ?: return
        overlay = null
        try { (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } catch (_: Exception) {}
    }

    private fun openIntent(ctx: Context, id: String) = Intent(ctx, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra("navigate_to", "home")
        putExtra("reconnect_reminder_id", id)
    }

    private fun open(ctx: Context, id: String) {
        report(ctx, id, "button_clicked")
        removeOverlay(ctx)
        try { ctx.startActivity(openIntent(ctx, id)) } catch (_: Exception) {}
    }

    private fun showNotification(ctx: Context, id: String, t: Array<String>, expires: Long): Boolean = try {
        val nm = NotificationManagerCompat.from(ctx)
        if (!nm.areNotificationsEnabled()) false else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                    .createNotificationChannel(NotificationChannel(CHANNEL, "Stay connected", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val pi = PendingIntent.getActivity(ctx, id.hashCode(), openIntent(ctx, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(t[0]).setContentText(t[1])
                .setStyle(NotificationCompat.BigTextStyle().bigText(t[1]))
                .setContentIntent(pi)
                .addAction(0, t[2], pi)
                .setTimeoutAfter((expires - System.currentTimeMillis()).coerceAtLeast(1_000L))
                .setOnlyAlertOnce(true).setAutoCancel(true).build()
            nm.cancel(TAG, 1) // one reminder card at a time
            nm.notify(TAG, 1, n)
            report(ctx, id, "notification_displayed"); true
        }
    } catch (e: Exception) { WorkerLog.add(ctx, "RECONNECT", "notification failed: ${e.javaClass.simpleName}"); false }

    /** Logout: remove this account's reminder overlay and card only. */
    @JvmStatic fun clearVisible(ctx: Context) {
        accountEpoch.incrementAndGet()
        main.post { removeOverlay(ctx.applicationContext) }
        try { NotificationManagerCompat.from(ctx).cancel(TAG, 1) } catch (_: Exception) {}
    }

    private fun language(ctx: Context): String =
        ReconnectReminderRules.lang(ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en"))

    /** Fire-and-forget lifecycle step with the worker's own login; never blocks presentation. */
    private fun report(ctx: Context, id: String, event: String) {
        Thread {
            try {
                BackendSync.authedPost(ctx.applicationContext, "https://paywwbuqycovjopryele.supabase.co/rest/v1/rpc/report_reconnect_reminder_event",
                    JSONObject().put("_reminder_id", id).put("_event", event))
            } catch (_: Exception) {}
        }.start()
    }
}
