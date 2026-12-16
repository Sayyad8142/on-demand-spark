package app.didisnow.worker

import android.app.KeyguardManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationManagerCompat

/**
 * Booking-specific, incident-time diagnostics persisted through WorkerLog.
 * No tokens, customer details, exception bodies or network identifiers are accepted.
 * Every failure is swallowed: diagnostics must never block delivery or acceptance.
 */
object NotificationDiagnostics {
    private const val PREFS = "booking_observations"
    private val generations = java.util.LinkedHashMap<String, Int>()
    @JvmStatic @Synchronized fun clear(ctx: Context) { generations.clear(); ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply() }
    @JvmStatic @Synchronized fun rememberOffer(ctx: Context, request: String?, value: String?) {
        val generation = ObservationRules.generation(value) ?: return
        if (request.isNullOrBlank()) return
        if (generations.size >= 100) generations.remove(generations.keys.first())
        generations[request] = generation
    }
    // Token claims are copied as untrusted evidence; the hosted ACK verifies them.
    @JvmStatic @Synchronized fun offerGeneration(ctx: Context, request: String?, token: String?): Int? {
        if (!token.isNullOrBlank()) try {
            val part = token.split(".")[1]
            val claims = org.json.JSONObject(String(android.util.Base64.decode(part, android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP), Charsets.UTF_8))
            if (request != null && claims.optString("r") != request) return null
            return claims.optInt("g", 0).takeIf { it > 0 }
        } catch (_: Throwable) { return null }
        if (request.isNullOrBlank()) return null
        return generations[request]
    }
    @Synchronized private fun persist(ctx: Context, event: org.json.JSONObject) {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val old = try { org.json.JSONArray(prefs.getString("events", "[]")) } catch (_: Throwable) { org.json.JSONArray() }
        val out = org.json.JSONArray()
        val now = System.currentTimeMillis()
        for (i in maxOf(0, old.length() - ObservationRules.MAX_EVENTS + 1) until old.length()) {
            val e = old.optJSONObject(i) ?: continue
            if (ObservationRules.keep(now, e.optLong("queued_at"), 0)) out.put(e)
        }
        out.put(event)
        prefs.edit().putString("events", out.toString()).apply()
    }
    @JvmStatic @Synchronized fun batch(ctx: Context, request: String?, generation: Int?): org.json.JSONArray {
        val all = try { org.json.JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("events", "[]")) } catch (_: Throwable) { org.json.JSONArray() }
        val out = org.json.JSONArray()
        val ids = HashSet<String>()
        for (i in 0 until all.length()) {
            val e = all.optJSONObject(i) ?: continue
            if (!ObservationRules.keep(System.currentTimeMillis(), e.optLong("queued_at"), 0)) continue
            if (request != null && (e.optString("booking_request_id") != request || e.optInt("offer_generation", 0) != (generation ?: 0))) continue
            if (!ids.add(e.optString("event_id"))) continue
            out.put(e)
            if (out.length() >= ObservationRules.BATCH_SIZE) break
        }
        return out
    }
    /**
     * Removes a sent batch only after the receiver's reply counts a final answer
     * (stored or refused) for every event. A missing or partial count keeps the
     * events for a later existing ACK/heartbeat; nothing here schedules a retry.
     */
    @JvmStatic @Synchronized fun settle(ctx: Context, sent: org.json.JSONArray?, responseBody: String?) {
        try {
            if (sent == null || sent.length() == 0 || responseBody.isNullOrBlank()) return
            val counts = org.json.JSONObject(responseBody).optJSONObject("diagnostics") ?: return
            if (!ObservationRules.batchSettled(sent.length(), counts.optInt("accepted", -1), counts.optInt("rejected", -1))) return
            val done = HashSet<String>()
            for (i in 0 until sent.length()) sent.optJSONObject(i)?.optString("event_id")?.let { done.add(it) }
            val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val old = org.json.JSONArray(prefs.getString("events", "[]"))
            val out = org.json.JSONArray()
            for (i in 0 until old.length()) {
                val e = old.optJSONObject(i) ?: continue
                if (e.optString("event_id") !in done) out.put(e)
            }
            prefs.edit().putString("events", out.toString()).apply()
        } catch (_: Throwable) {
            // Never affect booking receipt, display, ACK or acceptance.
        }
    }
    private fun part(value: String?, fallback: String = "unknown"): String {
        val safe = value?.take(64)?.replace(Regex("[^A-Za-z0-9_.:-]"), "_") ?: return fallback
        return safe.ifBlank { fallback }
    }

    private fun network(ctx: Context): String = try {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val caps = cm?.activeNetwork?.let { cm.getNetworkCapabilities(it) }
        when {
            caps == null -> "none"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "other"
        }
    } catch (_: Throwable) { "unknown" }

    @JvmStatic
    fun httpCategory(code: Int): String = when (code) {
        in 200..299 -> "2xx"
        400 -> "400"
        401, 403 -> "auth"
        408 -> "408"
        429 -> "429"
        in 400..499 -> "4xx"
        in 500..599 -> "5xx"
        else -> "network"
    }

    @JvmStatic
    @JvmOverloads
    fun record(
        ctx: Context,
        stage: String,
        bookingId: String? = null,
        bookingRequestId: String? = null,
        outcome: String = "ok",
        httpCode: Int? = null,
        observedOfferGeneration: Int? = null,
    ) {
        try {
            val app = ctx.applicationContext
            val pi = app.packageManager.getPackageInfo(app.packageName, 0)
            val build = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
            val locked = try {
                (app.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager)?.isKeyguardLocked?.toString() ?: "unknown"
            } catch (_: Throwable) { "unknown" }
            val notifications = try { NotificationManagerCompat.from(app).areNotificationsEnabled().toString() } catch (_: Throwable) { "unknown" }
            val overlay = try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) "not_required" else android.provider.Settings.canDrawOverlays(app).toString()
            } catch (_: Throwable) { "unknown" }
            val battery = try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) "not_required"
                else (app.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isIgnoringBatteryOptimizations(app.packageName)?.let { if (it) "unrestricted" else "optimized" } ?: "unknown"
            } catch (_: Throwable) { "unknown" }
            val message = buildString {
                append("stage=").append(part(stage))
                append(" booking=").append(part(bookingId, "none"))
                append(" request=").append(part(bookingRequestId, "none"))
                append(" outcome=").append(part(outcome))
                append(" app=").append(part(pi.versionName)).append('(').append(build).append(')')
                append(" android=").append(part(Build.VERSION.RELEASE)).append('/').append(Build.VERSION.SDK_INT)
                append(" device=").append(part(Build.MANUFACTURER)).append('/').append(part(Build.MODEL))
                append(" state=").append(MainActivity.appStateForDiagnostics())
                append(" locked=").append(locked)
                append(" net=").append(network(app))
                append(" notification_permission=").append(notifications)
                append(" overlay_permission=").append(overlay)
                append(" battery=").append(battery)
                httpCode?.let { append(" http=").append(httpCategory(it)) }
            }
            val observed = System.currentTimeMillis()
            // Only receipt/payload handling may use the immediately captured wire registry.
            // Older visible UI/server responses carry their own original token generation.
            val eventGeneration = observedOfferGeneration ?: if (stage in setOf("fcm_received", "payload_validated")) generations[bookingRequestId] else null
            persist(app, org.json.JSONObject().apply {
                put("event_id", "$bookingRequestId:${eventGeneration ?: "unknown"}:${part(stage)}:$observed")
                put("stage", part(stage)); put("outcome", part(outcome))
                put("booking_id", bookingId); put("booking_request_id", bookingRequestId)
                eventGeneration?.let { put("offer_generation", it) }
                put("observed_at", ObservationRules.iso(observed)); put("queued_at", observed)
                put("app_state", MainActivity.appStateForDiagnostics()); put("app_version", pi.versionName); put("app_build", build)
                put("network", network(app)); put("notification_permission", notifications)
                put("overlay_permission", overlay); put("battery", battery)
                if (Build.VERSION.SDK_INT >= 26) try {
                    val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as? android.app.NotificationManager
                    val channel = manager?.getNotificationChannel("booking_alerts")
                    put("booking_channel_importance", channel?.importance)
                    put("booking_channel_sound_configured", channel?.sound != null)
                } catch (_: Throwable) { /* unknown, never an audible-playback claim */ }
                httpCode?.let { put("http_category", httpCategory(it)) }
            })
            WorkerLog.add(app, "BOOKING_DIAG", message)
        } catch (_: Throwable) {
            // Never affect booking receipt, display, ACK or acceptance.
        }
    }
}
