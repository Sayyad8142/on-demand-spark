package app.didisnow.worker

import android.content.Context
import android.content.Intent
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.os.Build
import androidx.core.app.NotificationCompat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/** Push is a hint. Authenticate, read the exact own booking, then reuse the red activity. */
object ConfirmedCancellation {
    data class Verified(val id: String, val worker: String, val time: String, val started: Boolean, val epoch: Long, val jwt: String)
    private val grants = ConcurrentHashMap<String, Verified>()
    private val running = ConcurrentHashMap.newKeySet<String>()
    private const val STORE = "confirmed_cancellations_v1"
    private fun key(v: Verified) = "shown:${v.worker}:${v.id}"
    private fun current(c: Context, v: Verified) = NativeAccountLifetime.current(v.epoch) && BackendSync.sessionJwt(c) == v.jwt
    @JvmStatic fun isCurrent(c: Context, v: Verified): Boolean = current(c, v)

    private fun read(c: Context, id: String): Verified? {
        if (NativeEventScript.safeId(id).isEmpty()) return null
        val epoch = NativeAccountLifetime.capture()
        val jwt = BackendSync.freshSessionJwt(c) ?: return null
        val worker = PayoutNotificationAccount.ownWorker(c) ?: return null
        if (BackendSync.sessionJwt(c) != jwt || !NativeAccountLifetime.current(epoch)) return null
        var conn: HttpURLConnection? = null
        return try {
            conn = URL("https://paywwbuqycovjopryele.supabase.co/rest/v1/bookings?id=eq.$id&worker_id=eq.$worker&select=id,status,worker_id,scheduled_date,scheduled_time,started_at,otp_verified_at").openConnection() as HttpURLConnection
            conn.connectTimeout = 3000; conn.readTimeout = 3000
            conn.setRequestProperty("apikey", BackendSync.ANON_KEY_PUBLIC)
            conn.setRequestProperty("Authorization", "Bearer $jwt")
            if (conn.responseCode != 200) return null
            val row = JSONArray(conn.inputStream.bufferedReader().use { it.readText() }).optJSONObject(0) ?: return null
            if (row.optString("id") != id || !CancellationSignalRules.isConfirmed(row.optString("status"), row.optString("worker_id"), worker)) return null
            val time = listOf("scheduled_date", "scheduled_time").mapNotNull { row.optString(it).takeIf { s -> s.isNotBlank() && s != "null" } }.joinToString(" ")
            val started = listOf("started_at", "otp_verified_at").any { !row.isNull(it) && row.optString(it).isNotBlank() }
            Verified(id, worker, time, started, epoch, jwt).takeIf { current(c, it) }
        } catch (_: Exception) { null } finally { conn?.disconnect() }
    }

    /** Called on a background thread. Returns only a server-verified result. */
    @JvmStatic fun verify(c: Context, id: String): Verified? = read(c, id)

    /** Main thread only. Mark seen in the activity, NOT when Android merely accepts startActivity. */
    @JvmStatic fun present(c: Context, v: Verified): Boolean {
        if (!current(c, v)) return false
        val prefs = c.getSharedPreferences(STORE, Context.MODE_PRIVATE)
        if (prefs.getBoolean(key(v), false)) return true
        if (grants.containsKey(v.id)) return true
        if (!MainActivity.canOpenBookingActivity(c) && !Settings.canDrawOverlays(c)) return false
        grants[v.id] = v
        Handler(Looper.getMainLooper()).postDelayed({ grants.remove(v.id, v) }, 5000)
        return try {
            c.startActivity(Intent(c, BookingCancellationActivity::class.java).putExtra("booking_id", v.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (_: Exception) { grants.remove(v.id, v); false }
    }

    /** Activity cannot use arbitrary intent data or a stale account's grant. */
    @JvmStatic fun consume(c: Context, rawId: String?): Verified? {
        val id = NativeEventScript.safeId(rawId)
        if (id.isEmpty()) return null
        val v = grants.remove(id) ?: return null
        if (!current(c, v)) return null
        val prefs = c.getSharedPreferences(STORE, Context.MODE_PRIVATE)
        if (prefs.getBoolean(key(v), false) || !prefs.edit().putBoolean(key(v), true).commit()) return null
        return v
    }

    private fun notice(c: Context, v: Verified) {
        if (!current(c, v)) return
        val prefs = c.getSharedPreferences(STORE, Context.MODE_PRIVATE)
        if (prefs.getBoolean(key(v), false) || prefs.getBoolean("notice:${v.worker}:${v.id}", false)) return
        val manager = c.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        // Fresh channel: the old channel's spoken recording would duplicate the three TTS announcements.
        val channel = "booking_cancellations_verified_v1"
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(channel, "Booking cancellations", NotificationManager.IMPORTANCE_HIGH))
        val open = Intent(c, MainActivity::class.java).putExtra("navigate_to", "home").putExtra("booking_id", v.id).putExtra("alert_type", "BOOKING_CANCELLED")
        val tap = PendingIntent.getActivity(c, v.id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val lang = c.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")
        val title = when (lang) { "hi" -> "बुकिंग रद्द हो गई"; "te" -> "బుకింగ్ రద్దు చేయబడింది"; else -> "BOOKING CANCELLED" }
        try {
            manager.notify(("cancel:" + v.id).hashCode(), NotificationCompat.Builder(c, channel).setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title).setContentText(v.time).setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setOnlyAlertOnce(true).setAutoCancel(true).setContentIntent(tap).build())
            prefs.edit().putBoolean("notice:${v.worker}:${v.id}", true).apply()
        } catch (_: SecurityException) { /* No notification permission: retain hint for app open. */ }
    }

    @JvmStatic fun receive(c: Context, id: String) {
        if (!running.add(id)) return
        Thread {
            try {
                val v = read(c, id) ?: return@Thread
                Handler(Looper.getMainLooper()).post {
                    if (!current(c, v)) return@post
                    OfferQueue.releaseEndedBooking(c, id)
                    StartOtpAlarmEngine.cancel(c, id)
                    notice(c, v)
                    present(c, v)
                }
            } finally { running.remove(id) }
        }.start()
    }
}