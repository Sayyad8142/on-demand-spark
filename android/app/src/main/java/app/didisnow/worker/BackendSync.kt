package app.didisnow.worker

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.app.NotificationManager
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Background-safe HTTP helper to ping the Supabase `worker-boot-ping` edge
 * function with the worker's own login (BackendSync.freshSessionJwt); the
 * public key is only the gateway apikey, never the identity.
 *
 * Safe to call from BroadcastReceiver / WorkManager / Service contexts.
 */
object BackendSync {
    private const val SUPABASE_URL = "https://paywwbuqycovjopryele.supabase.co"
    // Public anon key (already shipped in JS bundle / .env).
    const val ANON_KEY_PUBLIC =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
        "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBheXd3YnVxeWNvdmpvcHJ5ZWxlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUxNjkyNjksImV4cCI6MjA3MDc0NTI2OX0." +
        "js1MaTBkjuGlaDfQjrZpZ9_G8Jy9ygNAB8KpNDiQg8o"
    private const val ANON_KEY = ANON_KEY_PUBLIC

    private const val ENDPOINT = "$SUPABASE_URL/functions/v1/worker-boot-ping"

    /** event ∈ "boot" | "package_replaced" | "fcm_received" | "manual" */
    fun pingBootSync(
        ctx: Context,
        event: String,
        fcmToken: String?,
    ): Boolean {
        val userId = resolveWorkerId(ctx)
        if (userId.isNullOrBlank()) {
            WorkerLog.add(ctx, "BACKEND", "skip $event — no stored login")
            return false
        }
        // user_id stays for the current live receiver; the server must take identity from the login.
        val body = JSONObject().apply {
            put("user_id", userId)
            put("event", event)
            if (!fcmToken.isNullOrBlank()) put("fcm_token", fcmToken)
            put("oem", "${Build.MANUFACTURER}/${Build.MODEL}")
            put("android_version", Build.VERSION.RELEASE)
        }
        val r = authedPost(ctx, ENDPOINT, body)
        WorkerLog.add(ctx, "BACKEND", "boot-ping event=$event token=${fcmToken != null} → $r")
        if (r == BackgroundAuthRules.Outcome.WAIT_FOR_LOGIN && event != "fcm_received") {
            PendingAuthCalls.enqueue(ctx, ENDPOINT, body, "boot-ping:$event")
        }
        return r == BackgroundAuthRules.Outcome.OK
    }

    /**
     * POST with the worker's OWN login only (never the public key as identity).
     * No login → WAIT_FOR_LOGIN (caller may queue). 401/403 → one forced refresh.
     */
    fun authedPost(ctx: Context, url: String, body: JSONObject): BackgroundAuthRules.Outcome {
        var jwt = freshSessionJwt(ctx) ?: return BackgroundAuthRules.Outcome.WAIT_FOR_LOGIN
        var code = try { postAck(url, jwt, body) } catch (_: Exception) { -1 }
        if (SessionRefreshRules.retryAfterAuthFailure(code, false)) {
            jwt = freshSessionJwt(ctx, forceRefresh = true) ?: return BackgroundAuthRules.Outcome.WAIT_FOR_LOGIN
            code = try { postAck(url, jwt, body) } catch (_: Exception) { -1 }
        }
        return BackgroundAuthRules.classify(code, true)
    }

    /** Upgrade-only check: never infer ownership from local preferences or decoded JWT claims. */
    fun legacyPendingOwner(ctx: Context, body: JSONObject): BackgroundAuthRules.Outcome {
        val jwt = freshSessionJwt(ctx) ?: return BackgroundAuthRules.Outcome.WAIT_FOR_LOGIN
        val original = body.optString("user_id").ifBlank { body.optString("worker_id") }
        if (original.isBlank()) return BackgroundAuthRules.Outcome.DROP
        return try {
            val connection = (URL("$SUPABASE_URL/auth/v1/user").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"; connectTimeout = 8000; readTimeout = 8000
                setRequestProperty("apikey", ANON_KEY); setRequestProperty("Authorization", "Bearer $jwt")
            }
            try {
                val code = connection.responseCode
                if (code !in 200..299) return BackgroundAuthRules.classify(code, true)
                val verified = JSONObject(connection.inputStream.bufferedReader().use { it.readText() }).optString("id")
                if (BackgroundAuthRules.legacyOwnerMatches(original, verified)) BackgroundAuthRules.Outcome.OK else BackgroundAuthRules.Outcome.DROP
            } finally { connection.disconnect() }
        } catch (_: Exception) { BackgroundAuthRules.Outcome.RETRY_LATER }
    }

    /**
     * Notify backend that an FCM booking alert reached the device, the popup
     * was rendered, or that a hard failure occurred.
     *
     * event ∈
     *   timestamps: "push_received" | "popup_shown" | "worker_seen"
     *   failures:   "popup_failed" | "permission_missing" | "overlay_blocked" | "app_killed" | "token_invalid"
     *
     * Uses the public anon apikey + the locally-stored worker_id (Firebase UID
     * in `worker_prefs.user_id`). Works in background, killed, and locked-screen
     * states where the Supabase user JWT may have expired.
     */
    /**
     * Resolve worker_id (== Firebase UID) from any durable store.
     * Falls back to CapacitorStorage.didi_session when worker_prefs.user_id
     * is missing (common after first login before AuthBridge writes, or after
     * a data-clear that only preserved CapacitorStorage). Backfills
     * worker_prefs on success.
     */
    fun resolveWorkerId(ctx: Context): String? {
        val app = ctx.applicationContext
        val workerPrefs = app.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        val fromPrefs = workerPrefs.getString("user_id", null)
        if (!fromPrefs.isNullOrBlank()) return fromPrefs

        val capPrefs = app.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
        val sessionJson = capPrefs.getString("didi_session", null)
            ?: capPrefs.getString("didi-worker-session", null)
        if (!sessionJson.isNullOrBlank()) {
            try {
                val obj = JSONObject(sessionJson)
                val userObj = obj.optJSONObject("user")
                val uid = userObj?.optString("id")?.takeIf { it.isNotBlank() }
                if (!uid.isNullOrBlank()) {
                    workerPrefs.edit().putString("user_id", uid).apply()
                    WorkerLog.add(ctx, "ACK", "backfilled user_id from CapacitorStorage")
                    return uid
                }
            } catch (_: Exception) {}
        }
        return null
    }

    /**
     * Notify backend of a booking delivery lifecycle event.
     *
     * event ∈
     *   timestamps: "push_received" | "popup_shown" | "worker_seen"
     *   failures:   "popup_failed" | "permission_missing" | "overlay_blocked" | "app_killed" | "token_invalid"
     *
     * Durability:
     *   - missing worker_id → queued, flushed on next login / resume / boot
     *   - network / 5xx failure → queued + AckRetryWorker scheduled (exp backoff)
     *   - terminal 4xx (except 401/403) → dropped, not retried
     */
    /** Canonical event names; `booking_seen` is an accepted alias of `worker_seen`. */
    fun canonicalAckEvent(event: String): String = if (event == "booking_seen") "worker_seen" else event

    fun ackDelivery(
        ctx: Context,
        bookingId: String?,
        rawEvent: String,
        bookingRequestId: String? = null,
        ackToken: String? = null,
    ): Boolean {
        if (bookingId.isNullOrBlank() && bookingRequestId.isNullOrBlank()) {
            WorkerLog.add(ctx, "ACK", "skip $rawEvent — no booking id/request id")
            return false
        }

        val event = canonicalAckEvent(rawEvent)
        val clientEventAt = ObservationRules.iso()
        val observedAppState = MainActivity.appStateForDiagnostics()
        val offerGeneration = NotificationDiagnostics.offerGeneration(ctx, bookingRequestId, ackToken)
        val gen = AckQueue.generation(ctx)
        val workerId = resolveWorkerId(ctx)
        // Phase 1C: a signed ack_token authenticates on its own, so a missing
        // local worker_id only blocks token-less ACKs.
        if (workerId.isNullOrBlank() && ackToken.isNullOrBlank() && sessionJwt(ctx) == null) {
            WorkerLog.add(ctx, "ACK", "queue $event — no worker_id available yet")
            AckQueue.enqueue(ctx, bookingId, bookingRequestId, event, appVersion(ctx), "no_worker_id", ackToken, gen, clientEventAt, offerGeneration, observedAppState)
            return false
        }

        val result = sendAckHttp(ctx, workerId, bookingId, bookingRequestId, event, attempt = 1, ackToken = ackToken, clientEventAt = clientEventAt, offerGeneration = offerGeneration, observedAppState = observedAppState)
        val ok = result == AckResult.OK
        if (result == AckResult.RETRY) {
            AckQueue.enqueue(ctx, bookingId, bookingRequestId, event, appVersion(ctx), "http_fail", ackToken, gen, clientEventAt, offerGeneration, observedAppState)
            AckRetryWorker.enqueue(ctx, "ack_fail:$event")
        }
        return ok
    }

    /** Called by AckRetryWorker — never re-enqueues (WorkManager owns retries). */
    fun sendAckDirect(
        ctx: Context,
        bookingId: String?,
        bookingRequestId: String?,
        event: String,
        attempt: Int,
        ackToken: String? = null,
        clientEventAt: String? = null,
        offerGeneration: Int? = null,
        observedAppState: String? = null,
        originalOfferDeadline: Long = 0L,
        observedAppVersion: String? = null,
        observedAppBuild: Long? = null,
    ): AckResult {
        val workerId = resolveWorkerId(ctx)
        if (workerId.isNullOrBlank() && ackToken.isNullOrBlank() && sessionJwt(ctx) == null) return AckResult.RETRY
        return sendAckHttp(ctx, workerId, bookingId, bookingRequestId, event, attempt, ackToken, clientEventAt, offerGeneration, observedAppState, originalOfferDeadline, observedAppVersion, observedAppBuild)
    }

    /**
     * Phase 1C outcome. REJECTED (400, or 401/403 on a token ACK) is never a
     * successful acknowledgment: it is logged and dropped, not retried with
     * the same (invalid/expired) token.
     */
    enum class AckResult { OK, RETRY, REJECTED }

    /** Mirrors LEGACY_ACK_EVENT in src/lib/bookingAck.ts. */
    val LEGACY_ACK_EVENT: Map<String, String> = mapOf(
        "push_received" to "received",
        "popup_shown" to "opened",
        "worker_seen" to "opened",
    )

    /** Pure classification — mirrored by src/lib/__tests__/ackToken.test.ts. */
    fun classifyAckHttp(code: Int, hasToken: Boolean): AckResult = when {
        code in 200..299 -> AckResult.OK
        code == 401 || code == 403 -> AckResult.REJECTED // never loop on auth failure
        code == 408 || code == 429 -> AckResult.RETRY
        code in 400..499 -> AckResult.REJECTED
        else -> AckResult.RETRY
    }

    /** Delivery confirmations that may use the login fallback (taps never). Mirrors SESSION_FALLBACK_EVENTS. */
    val SESSION_FALLBACK_EVENTS: Set<String> = setOf("push_received", "popup_shown", "worker_seen")

    /** Pure: mirrors sessionFallbackAllowed() in src/lib/bookingAck.ts. */
    fun sessionFallbackAllowed(event: String, code: Int, sentToken: Boolean): Boolean =
        sentToken && code == 401 && event in SESSION_FALLBACK_EVENTS // 403 = identity answer, final

    /**
     * Current worker login (Supabase session JWT written by AuthContext into
     * CapacitorStorage.didi_session). Returned only if not expiring within 30 s.
     * Cleared on logout, so a logged-out phone never authenticates. Never logged.
     */
    internal fun sessionJwt(ctx: Context): String? {
        return try {
            val cap = ctx.applicationContext.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            // didi_session = AuthContext mirror; didi-worker-session = supabase-js
            // storage (auto-refreshed while the app runs). Freshest usable wins.
            val jwt = listOf("didi_session", "didi-worker-session")
                .mapNotNull { k ->
                    cap.getString(k, null)?.let { raw ->
                        try {
                            val o = JSONObject(raw)
                            o.optString("accessToken").ifBlank { o.optString("access_token") }.ifBlank { null }
                        } catch (_: Exception) { null }
                    }
                }
                .maxByOrNull { AckQueue.tokenExpiryMs(it) ?: 0L } ?: return null
            val exp = AckQueue.tokenExpiryMs(jwt) ?: return null
            if (exp - 30_000 > System.currentTimeMillis()) jwt else null
        } catch (_: Exception) { null }
    }

    private val refreshLock = Any()
    @Volatile private var lastRefreshFailAt = 0L

    private fun sessionUserId(o: JSONObject?): String? =
        o?.optJSONObject("user")?.optString("id")?.ifBlank { null }

    /**
     * Worker's OWN login for background calls: the stored login when still fresh,
     * otherwise ONE refresh-token exchange (single-flight, 5-min backoff on failure)
     * written back to both login stores so the app and native code stay in sync.
     * The refreshed login is used only if it belongs to the same stored account.
     * Returns null when the worker must sign in again. Tokens are never logged.
     */
    internal fun freshSessionJwt(ctx: Context, forceRefresh: Boolean = false): String? {
        if (!forceRefresh) sessionJwt(ctx)?.let { return it }
        synchronized(refreshLock) {
            if (!forceRefresh) sessionJwt(ctx)?.let { return it }
            val now = System.currentTimeMillis()
            if (!SessionRefreshRules.mayAttemptRefresh(now, lastRefreshFailAt)) return null
            val jwt = refreshStoredSession(ctx)
            lastRefreshFailAt = if (jwt == null) now else 0L
            return jwt
        }
    }

    private fun refreshStoredSession(ctx: Context): String? {
        val heldEpoch = NativeAccountLifetime.capture()
        return try {
            val cap = ctx.applicationContext.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            val web = cap.getString("didi-worker-session", null)?.let { try { JSONObject(it) } catch (_: Exception) { null } }
            val native = cap.getString("didi_session", null)?.let { try { JSONObject(it) } catch (_: Exception) { null } }
            // Prefer the supabase-js copy (auto-refreshed while the app runs).
            val refreshToken = web?.optString("refresh_token")?.ifBlank { null }
                ?: native?.optString("refreshToken")?.ifBlank { null }
                ?: run { WorkerLog.add(ctx, "AUTH", "refresh skipped — no stored login"); return null }
            val storedUser = sessionUserId(web) ?: sessionUserId(native)
            val c = (URL("$SUPABASE_URL/auth/v1/token?grant_type=refresh_token").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8_000
                readTimeout = 8_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", ANON_KEY)
            }
            c.outputStream.use { it.write(JSONObject().put("refresh_token", refreshToken).toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            if (code !in 200..299) {
                c.disconnect()
                WorkerLog.add(ctx, "AUTH", if (SessionRefreshRules.loginNeedsReauth(code)) "refresh refused http=$code — sign-in needed in app" else "refresh failed http=$code")
                return null
            }
            val resp = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
            c.disconnect()
            val access = resp.optString("access_token").ifBlank { null }
            val user = resp.optJSONObject("user")
            if (!SessionRefreshRules.acceptRefreshed(storedUser, user?.optString("id"), access)) {
                WorkerLog.add(ctx, "AUTH", "refresh discarded — account mismatch or empty")
                return null
            }
            val newRefresh = resp.optString("refresh_token").ifBlank { refreshToken }
            val expiresIn = resp.optInt("expires_in", 3600)
            val expiresAt = resp.optLong("expires_at", System.currentTimeMillis() / 1000 + expiresIn)
            val webOut = (web ?: JSONObject()).apply {
                put("access_token", access); put("refresh_token", newRefresh)
                put("expires_in", expiresIn); put("expires_at", expiresAt); put("token_type", "bearer")
                if (user != null) put("user", user)
            }
            val nativeOut = (native ?: JSONObject()).apply {
                put("accessToken", access); put("refreshToken", newRefresh); put("expiresIn", expiresIn)
                if (user != null) put("user", user)
            }
            synchronized(NativeAccountLifetime.LOCK) {
                if (!NativeAccountLifetime.current(heldEpoch)) return null
                // A later JS refresh or logout changed storage while this HTTP request ran.
                val current = cap.getString("didi-worker-session", null)?.let { try { JSONObject(it) } catch (_: Exception) { null } }
                val currentNative = cap.getString("didi_session", null)?.let { try { JSONObject(it) } catch (_: Exception) { null } }
                val currentRefresh = current?.optString("refresh_token")?.ifBlank { null }
                    ?: currentNative?.optString("refreshToken")?.ifBlank { null }
                if (currentRefresh != refreshToken) return sessionJwt(ctx)
                cap.edit().putString("didi-worker-session", webOut.toString()).putString("didi_session", nativeOut.toString()).commit()
                ctx.applicationContext.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE).edit().putString("supabase_jwt", access).apply()
            }
            WorkerLog.add(ctx, "AUTH", "login refreshed for background call")
            access
        } catch (e: Exception) {
            WorkerLog.add(ctx, "AUTH", "refresh error: ${e.javaClass.simpleName}")
            null
        }
    }

    private data class AckHttpResponse(val code: Int, val body: String)

    private fun postAckResponse(url: String, auth: String, body: JSONObject): AckHttpResponse {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8_000
            readTimeout = 8_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("apikey", ANON_KEY)
            setRequestProperty("Authorization", "Bearer $auth")
        }
        return try {
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val responseBody = (if (code in 200..299) c.inputStream else c.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            AckHttpResponse(code, responseBody)
        } finally {
            c.disconnect()
        }
    }

    private fun postAck(url: String, auth: String, body: JSONObject): Int =
        postAckResponse(url, auth, body).code

    /** A 2xx skipped response is terminal but is not device delivery evidence. */
    fun skippedAckBody(body: String): Boolean = try {
        val json = JSONObject(body.ifBlank { "{}" })
        json.optBoolean("skipped", false) || json.optString("reason") == "request_not_found" ||
            (json.has("ok") && !json.optBoolean("ok")) || (json.has("logged") && !json.optBoolean("logged")) ||
            json.optBoolean("stale_generation", false) || (json.has("applied") && !json.optBoolean("applied"))
    } catch (_: Exception) { false }

    private fun sendAckHttp(
        ctx: Context,
        workerId: String?,
        bookingId: String?,
        bookingRequestId: String?,
        event: String,
        attempt: Int,
        ackToken: String? = null,
        clientEventAt: String? = null,
        offerGeneration: Int? = null,
        observedAppState: String? = null,
        originalOfferDeadline: Long = 0L,
        observedAppVersion: String? = null,
        observedAppBuild: Long? = null,
    ): AckResult {
        val url = "$SUPABASE_URL/functions/v1/ack-booking-delivery"
        val usableToken = if (AckQueue.isTokenExpired(ackToken)) null else ackToken
        if (usableToken.isNullOrBlank() && event !in SESSION_FALLBACK_EVENTS) {
            NotificationDiagnostics.record(ctx, "ack_request", bookingId, bookingRequestId, "${event}_no_signed_token")
            return AckResult.REJECTED
        }
        val body = JSONObject().apply {
            if (!bookingId.isNullOrBlank()) put("booking_id", bookingId)
            if (!bookingRequestId.isNullOrBlank()) put("booking_request_id", bookingRequestId)
            // The signed token is the primary proof. A phone-supplied worker id is never identity proof.
            if (!usableToken.isNullOrBlank()) put("ack_token", usableToken)
            put("event_type", event)
            clientEventAt?.let { put("client_event_at", it) }
            offerGeneration?.let { put("offer_generation", it) }
            put("app_state", observedAppState ?: MainActivity.appStateForDiagnostics())
            put("app_version", observedAppVersion ?: appVersion(ctx))
            put("native_app_version", observedAppVersion ?: appVersion(ctx))
            put("native_version_code", observedAppBuild ?: nativeVersionCode(ctx))
            put("build_number", observedAppBuild ?: nativeVersionCode(ctx))
            put("app_platform", "android")
            put("attempt", attempt)
            put("device_info", JSONObject().apply {
                if (ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED) put("native_observations", NotificationDiagnostics.batch(ctx, bookingRequestId, offerGeneration))
                put("oem", "${Build.MANUFACTURER}/${Build.MODEL}")
                put("android_version", Build.VERSION.RELEASE)
                put("sdk", Build.VERSION.SDK_INT)
                put("app_state", observedAppState ?: MainActivity.appStateForDiagnostics())
                put("network", networkType(ctx))
                put("notification_permission", if (notificationsEnabled(ctx)) "granted" else "denied")
                put("battery_optimized", !batteryOptimizationDisabled(ctx))
            })
        }

        return try {
            // Signed ACK first. Without it, only delivery confirmations use the worker's own login.
            val primaryAuth = if (!usableToken.isNullOrBlank()) ANON_KEY else freshSessionJwt(ctx)
                ?: run {
                    NotificationDiagnostics.record(ctx, "ack_retry", bookingId, bookingRequestId, "${event}_login_required")
                    return AckResult.RETRY
                }
            var response = postAckResponse(url, primaryAuth, body)
            if (sessionFallbackAllowed(event, response.code, !usableToken.isNullOrBlank())) {
                val jwt = freshSessionJwt(ctx)
                if (jwt != null) {
                    val fbBody = JSONObject(body.toString()).apply {
                        remove("ack_token")
                        remove("worker_id")
                    }
                    response = postAckResponse(url, jwt, fbBody)
                    WorkerLog.add(ctx, "ACK", "$event session-fallback → http=${response.code}")
                } else {
                    WorkerLog.add(ctx, "ACK", "$event token refused, no current login — queued for next open")
                    NotificationDiagnostics.record(ctx, "ack_retry", bookingId, bookingRequestId, "${event}_login_required", response.code)
                    return AckResult.RETRY
                }
            } else if (usableToken.isNullOrBlank() && response.code == 401) {
                // A refused login gets one forced refresh; never an anonymous identity fallback.
                val jwt = freshSessionJwt(ctx, forceRefresh = true)
                if (jwt != null) response = postAckResponse(url, jwt, body)
                else {
                    NotificationDiagnostics.record(ctx, "ack_retry", bookingId, bookingRequestId, "${event}_login_required", response.code)
                    return AckResult.RETRY
                }
            }
            if (response.code in 200..299) NotificationDiagnostics.settle(ctx, body.optJSONObject("device_info")?.optJSONArray("native_observations"), response.body)
            var result = classifyAckHttp(response.code, !usableToken.isNullOrBlank())
            if (result == AckResult.OK && skippedAckBody(response.body)) result = AckResult.REJECTED
            val ok = result == AckResult.OK
            WorkerLog.add(ctx, "ACK", "$event booking=${bookingId ?: bookingRequestId} attempt=$attempt → http=${response.code}")
            NotificationDiagnostics.record(ctx, "ack_request", bookingId, bookingRequestId,
                "${event}_${result.name.lowercase()}", response.code)

            if (ok && !bookingId.isNullOrBlank() && (event == "popup_shown" || event == "worker_seen")) {
                try { AckWatchdogWorker.cancel(ctx, bookingId, bookingRequestId, offerGeneration, ObservationRules.watchdogDeadline(originalOfferDeadline, AckQueue.tokenExpiryMs(ackToken)?.let { it / 1000L })) } catch (_: Exception) {}
            }
            if (result == AckResult.REJECTED) {
                WorkerLog.add(ctx, "ACK", "$event REJECTED http=${response.code} — not acknowledged, dropping")
            }
            result
        } catch (e: Exception) {
            WorkerLog.add(ctx, "ACK", "$event booking=${bookingId ?: bookingRequestId} attempt=$attempt FAILED: ${e.javaClass.simpleName}")
            NotificationDiagnostics.record(ctx, "ack_retry", bookingId, bookingRequestId, "${event}_network")
            AckResult.RETRY
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Missed-booking diagnostic — mirrors src/lib/missedBookingDiagnostics.ts
    // ─────────────────────────────────────────────────────────────────────────

    private const val MISSED_ENDPOINT = "$SUPABASE_URL/functions/v1/report-missed-booking"

    fun reportMissedBooking(
        ctx: Context,
        bookingId: String?,
        bookingRequestId: String?,
        reason: String,
        extra: JSONObject? = null,
    ): Boolean {
        val userId = resolveWorkerId(ctx)
        if (userId.isNullOrBlank()) {
            WorkerLog.add(ctx, "MISSED", "skip $reason — no user_id in prefs")
            return false
        }

        val body = JSONObject().apply {
            put("user_id", userId)
            if (!bookingId.isNullOrBlank()) put("booking_id", bookingId)
            if (!bookingRequestId.isNullOrBlank()) put("booking_request_id", bookingRequestId)
            put("reason", reason)
            put("platform", "android")
            put("app_state", MainActivity.appStateForDiagnostics())
            put("app_version", appVersion(ctx))
            put("network_online", networkType(ctx) != "none")
            put("notification_permission", if (notificationsEnabled(ctx)) "granted" else "denied")
            put("battery_optimized", !batteryOptimizationDisabled(ctx))
            put("manufacturer", Build.MANUFACTURER)
            put("model", Build.MODEL)
            put("sdk", Build.VERSION.SDK_INT)
            put("extra", JSONObject(extra?.toString() ?: "{}").apply {
                if (!has("client_event_at")) put("client_event_at", ObservationRules.iso())
                put("delivery_verdict", "unverified")
                if (ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED) put("native_observations", NotificationDiagnostics.batch(ctx, bookingRequestId, optInt("offer_generation", 0).takeIf { it > 0 }))
            })
        }

        val r = authedPost(ctx, MISSED_ENDPOINT, body)
        WorkerLog.add(ctx, "MISSED", "$reason booking=$bookingId → $r")
        if (r == BackgroundAuthRules.Outcome.WAIT_FOR_LOGIN || r == BackgroundAuthRules.Outcome.RETRY_LATER) {
            PendingAuthCalls.enqueue(ctx, MISSED_ENDPOINT, body, "missed:$reason:${bookingRequestId ?: bookingId}:${extra?.optInt("offer_generation", 0) ?: 0}")
        }
        return r == BackgroundAuthRules.Outcome.OK
    }

    fun reportMissedBookingAsync(
        ctx: Context,
        bookingId: String?,
        bookingRequestId: String?,
        reason: String,
        extra: JSONObject? = null,
    ) {
        Thread({ reportMissedBooking(ctx, bookingId, bookingRequestId, reason, extra) }, "missed-$reason").start()
    }

    // ── Presentation ACK dedup (survives process death; Activity+Overlay race) ──
    private const val DEDUP_PREFS = "ack_dedup"
    private const val DEDUP_TTL_MS = 15 * 60 * 1000L

    /** Returns true if this (event, offer) has not been acked recently. */
    private fun markAckOnce(ctx: Context, event: String, offerKey: String): Boolean {
        return try {
            val prefs = ctx.getSharedPreferences(DEDUP_PREFS, Context.MODE_PRIVATE)
            val key = "$event:$offerKey"
            val now = System.currentTimeMillis()
            val last = prefs.getLong(key, 0L)
            if (last > 0L && now - last < DEDUP_TTL_MS) return false
            val editor = prefs.edit().putLong(key, now)
            // Cheap GC of stale entries.
            prefs.all.forEach { (k, v) ->
                if (v is Long && now - v > DEDUP_TTL_MS) editor.remove(k)
            }
            editor.apply()
            true
        } catch (_: Exception) {
            true // never block a real ACK because dedup failed
        }
    }

    /**
     * Durable ack. The raw background thread used previously was frequently
     * killed/frozen by the OS as soon as onMessageReceived() returned while the
     * app was backgrounded, so push_received ACKs never reached the backend.
     *
     * We now persist the ACK first (AckQueue) and schedule AckRetryWorker —
     * WorkManager survives process freeze/kill — while still attempting the
     * inline send for the fast path. The entry is removed on inline success.
     */
    /** Events emitted at most once per offer per device (duplicate protection). */
    private val ONCE_PER_OFFER_EVENTS = setOf(
        "popup_shown", "worker_seen", "accept_tapped", "reject_tapped", "offer_expired", "offer_dismissed",
    )

    fun ackDeliveryAsync(
        ctx: Context,
        bookingId: String?,
        event: String,
        bookingRequestId: String? = null,
        ackToken: String? = null,
    ) {
        if (bookingId.isNullOrBlank() && bookingRequestId.isNullOrBlank()) return
        val app = ctx.applicationContext
        val gen = AckQueue.generation(app)
        val clientEventAt = ObservationRules.iso()
        val offerGeneration = NotificationDiagnostics.offerGeneration(app, bookingRequestId, ackToken)
        val observedAppState = MainActivity.appStateForDiagnostics()
        val offerDeadline = AckQueue.tokenExpiryMs(ackToken)?.let { it / 1000L } ?: 0L
        // Duplicate protection: Activity + Overlay can both present the same
        // offer (fallback races). Presentation events are emitted exactly once
        // per offer per device within DEDUP_TTL_MS.
        if (event in ONCE_PER_OFFER_EVENTS) {
            if (!markAckOnce(app, event, ObservationRules.identity(bookingRequestId, bookingId, offerGeneration, offerDeadline, event))) {
                WorkerLog.add(app, "ACK", "skip duplicate $event booking=${bookingId ?: bookingRequestId}")
                return
            }
        }

        try {
            AckQueue.enqueue(app, bookingId, bookingRequestId, event, appVersion(app), "durable", ackToken, gen, clientEventAt, offerGeneration, observedAppState)
            AckRetryWorker.enqueue(app, "ack:$event")
        } catch (e: Exception) {
            WorkerLog.add(app, "ACK", "durable enqueue failed: ${e.message}")
        }
        Thread({
            if (gen != AckQueue.generation(app)) return@Thread
            val effectiveToken = if (AckQueue.isTokenExpired(ackToken)) null else ackToken
            if (effectiveToken.isNullOrBlank() && event !in SESSION_FALLBACK_EVENTS) return@Thread
            val result = try {
                sendAckDirect(app, bookingId, bookingRequestId, event, attempt = 1, ackToken = effectiveToken, clientEventAt = clientEventAt, offerGeneration = offerGeneration, observedAppState = observedAppState, originalOfferDeadline = offerDeadline)
            } catch (_: Exception) { AckResult.RETRY }
            // OK → done; REJECTED → never acked, drop so the bad token is not replayed.
            if (result != AckResult.RETRY) {
                try {
                    AckQueue.remove(
                        app,
                        AckQueue.Entry(bookingId, bookingRequestId, event, System.currentTimeMillis(), 0, null, null, null, offerDeadline, clientEventAt, offerGeneration, observedAppState),
                    )
                } catch (_: Exception) {}
            }
        }, "ack-$event").start()
    }


    /** Convenience for failure events (popup_failed, overlay_blocked, etc). */
    fun ackFailureAsync(ctx: Context, bookingId: String?, reason: String, bookingRequestId: String? = null, ackToken: String? = null) {
        ackDeliveryAsync(ctx, bookingId, reason, bookingRequestId, ackToken)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Heartbeat — posts to worker-heartbeat edge function. Safe to call from a
    // foreground service ticker; works in background / screen-off / locked.
    // ─────────────────────────────────────────────────────────────────────────

    private const val HEARTBEAT_ENDPOINT = "$SUPABASE_URL/functions/v1/worker-heartbeat"

    /**
     * Keep the legacy anon + worker_id heartbeat when no fresh login is stored.
     * Turn OFF only after the staged server identity guard is live (see
     * docs/security-fixes-2026-11-11/update-system/), otherwise phones whose login
     * expired in the background would stop reporting and look unreachable.
     */
    private const val HEARTBEAT_LEGACY_ID_FALLBACK = false // server now requires the own-worker login (contract 2026-11-26)

    private fun batteryLevel(ctx: Context): Int {
        return try {
            val bm = ctx.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        } catch (_: Exception) { -1 }
    }

    private fun networkType(ctx: Context): String {
        return try {
            val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return "unknown"
            val net = cm.activeNetwork ?: return "none"
            val caps = cm.getNetworkCapabilities(net) ?: return "none"
            when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
                else -> "other"
            }
        } catch (_: Exception) { "unknown" }
    }

    private fun batteryOptimizationDisabled(ctx: Context): Boolean {
        return try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
            val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
            pm.isIgnoringBatteryOptimizations(ctx.packageName)
        } catch (_: Exception) { false }
    }

    private fun notificationsEnabled(ctx: Context): Boolean {
        return try { NotificationManagerCompat.from(ctx).areNotificationsEnabled() } catch (_: Exception) { false }
    }

    /** Native APK versionCode — proves which APK is actually installed (OTA cannot change it). */
    private fun nativeVersionCode(ctx: Context): Long {
        return try {
            val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode
            else @Suppress("DEPRECATION") pi.versionCode.toLong()
        } catch (_: Exception) { -1L }
    }

    private fun appVersion(ctx: Context): String {
        return try {
            val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
            pi.versionName ?: "unknown"
        } catch (_: Exception) { "unknown" }
    }

    /**
     * Fire a heartbeat. Returns true on HTTP 2xx.
     * `appState` is the trigger reason; it is mapped to foreground/background by HeartbeatRules.
     */
    fun sendHeartbeat(ctx: Context, appState: String): Boolean {
        val epoch = NativeAccountLifetime.capture()
        val prefs = ctx.applicationContext
            .getSharedPreferences("worker_prefs", Context.MODE_PRIVATE)
        val accountId = prefs.getString("user_id", null)
        fun currentAccount() = NativeAccountLifetime.current(epoch, accountId, prefs.getString("user_id", null))
        if (accountId.isNullOrBlank()) return false
        val fcmToken = prefs.getString("last_known_fcm_token", null)
            ?: prefs.getString("pending_fcm_token", null)

        // Pin all snapshot fields and refreshed credentials to the initiating account.
        // The legacy anonymous fallback stays OFF; receiver contracts are unchanged.
        val jwt = freshSessionJwt(ctx)
        if (!currentAccount()) return false
        if (jwt == null && !HEARTBEAT_LEGACY_ID_FALLBACK) {
            WorkerLog.add(ctx, "HEARTBEAT", "skip — login expired; worker must open the app to sign in again")
            return false
        }
        // Resolve through the installed server contract; never send the Auth UUID as worker_id.
        fun operationalWorker(auth: String): String? = try {
            if (!currentAccount()) null else {
                val result = postAckResponse("$SUPABASE_URL/rest/v1/rpc/get_my_worker_operational_state", auth, JSONObject())
                if (!currentAccount() || result.code !in 200..299) null else {
                    val state = JSONObject(result.body)
                    OperationalHeartbeatRules.workerId(state.optInt("contract_version"), state.optString("status"), state.optString("worker_id"), state.optString("bank_requirement"), state.optBoolean("registration_restricted"))
                }
            }
        } catch (_: Exception) { null }
        val workerId = operationalWorker(jwt ?: return false) ?: return false
        val body = JSONObject().apply {
            // Live receiver still requires worker_id (returns 400 without it); always send our own id
            // until the staged identity guard is deployed. The login JWT is still sent when fresh.
            put("worker_id", workerId)
            put("auth_mode", if (jwt != null) "session" else "legacy_worker_id")
            put("app_state", HeartbeatRules.appStateFor(appState, MainActivity.appStateForDiagnostics() == "foreground"))
            put("heartbeat_reason", appState)
            put("battery_level", batteryLevel(ctx))
            put("network_type", networkType(ctx))
            put("app_version", appVersion(ctx))
            put("native_app_version", appVersion(ctx))
            put("native_version_code", nativeVersionCode(ctx))
            put("build_number", nativeVersionCode(ctx))
            put("app_platform", "android")
            put("notification_permission", if (notificationsEnabled(ctx)) "granted" else "denied")
            put("notification_permission_granted", notificationsEnabled(ctx))
            put("battery_optimization_disabled", batteryOptimizationDisabled(ctx))
            put("device_manufacturer", Build.MANUFACTURER.lowercase())
            if (!fcmToken.isNullOrBlank()) put("fcm_token", fcmToken)
            put("device_info", JSONObject().apply {
                if (ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED) put("native_observations", NotificationDiagnostics.batch(ctx, null, null))
                put("observed_at", ObservationRules.iso())
                put("activity_source", appState)
                put("foreground_open_observed", appState in setOf("open", "login", "foreground") && MainActivity.appStateForDiagnostics() == "foreground")
                put("manufacturer", Build.MANUFACTURER)
                put("model", Build.MODEL)
                put("android_version", Build.VERSION.RELEASE)
                put("sdk", Build.VERSION.SDK_INT)
                put("platform", "android")
                put("notification_permission", if (notificationsEnabled(ctx)) "granted" else "denied")
                put("battery_optimized", !batteryOptimizationDisabled(ctx))
            })
        }

        var replyBody = ""
        fun post(auth: String): Int {
            if (!currentAccount()) return 0
            val conn = (URL(HEARTBEAT_ENDPOINT).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8_000
                readTimeout = 8_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("apikey", ANON_KEY)
                setRequestProperty("Authorization", "Bearer $auth")
            }
            if (!currentAccount()) { conn.disconnect(); return 0 }
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            // The reply is read only to settle a sent diagnostic batch; never needed for the heartbeat itself.
            replyBody = if (ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED && code in 200..299) {
                try { conn.inputStream.bufferedReader().use { it.readText() } } catch (_: Exception) { "" }
            } else ""
            conn.disconnect()
            return code
        }

        return try {
            var code = post(jwt ?: return false)
            if (!currentAccount()) return false
            // Login refused (revoked/expired server-side): re-authenticate ONCE, never loop.
            if (jwt != null && SessionRefreshRules.retryAfterAuthFailure(code, alreadyRetried = false)) {
                val again = freshSessionJwt(ctx, forceRefresh = true)
                if (!currentAccount()) return false
                code = if (again != null && operationalWorker(again) == workerId && currentAccount()) post(again) else code
                if (code == 401 || code == 403) WorkerLog.add(ctx, "HEARTBEAT", "login refused — sign-in needed in app")
            }
            val ok = currentAccount() && code in 200..299
            if (ok) NotificationDiagnostics.settle(ctx, body.optJSONObject("device_info")?.optJSONArray("native_observations"), replyBody)
            if (ok) try { PendingAuthCalls.flush(ctx) } catch (_: Exception) {}
            WorkerLog.add(ctx, "HEARTBEAT", "state=$appState auth=${if (jwt != null) "session" else "legacy"} token=${fcmToken != null} → http=$code")
            ok
        } catch (e: Exception) {
            WorkerLog.add(ctx, "HEARTBEAT", "state=$appState FAILED: ${e.message}")
            false
        }
    }

    /** Fire-and-forget heartbeat on a background thread. */
    fun sendHeartbeatAsync(ctx: Context, appState: String) {
        Thread({ sendHeartbeat(ctx, appState) }, "heartbeat-$appState").start()
    }
}

