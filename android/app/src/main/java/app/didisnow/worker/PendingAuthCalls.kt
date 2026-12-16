package app.didisnow.worker

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Small durable queue for background calls that could not run because the
 * worker's login was temporarily unavailable. Flushed after a successful
 * login (heartbeat with a fresh session). Bounded by BackgroundAuthRules.
 * Bodies never contain tokens.
 */
object PendingAuthCalls {
    private const val PREFS = "pending_auth_calls"
    private const val KEY = "queue"
    private val lock = Any()

    fun enqueue(ctx: Context, endpoint: String, body: JSONObject, dedupKey: String) {
        synchronized(lock) {
            val arr = read(ctx)
            for (i in 0 until arr.length()) {
                val prior = arr.optJSONObject(i) ?: continue
                if (prior.optString("key") == dedupKey && prior.optLong("account_epoch", -1L) == AckQueue.generation(ctx) &&
                    BackgroundAuthRules.keepPending(System.currentTimeMillis(), prior.optLong("created"), prior.optInt("attempts"))) return
            }
            val out = JSONArray()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                if (o.optString("key") != dedupKey) out.put(o)
            }
            out.put(JSONObject().apply {
                put("key", dedupKey); put("endpoint", endpoint); put("body", body)
                put("created", System.currentTimeMillis()); put("attempts", 0); put("account_epoch", AckQueue.generation(ctx))
            })
            val start = maxOf(0, out.length() - BackgroundAuthRules.PENDING_MAX_ENTRIES)
            val trimmed = JSONArray()
            for (i in start until out.length()) trimmed.put(out.get(i))
            write(ctx, trimmed)
        }
    }

    /** Sends queued calls with the current login; keeps only retryable ones. */
    fun flush(ctx: Context) {
        val accountEpoch = AckQueue.generation(ctx)
        val items = synchronized(lock) { read(ctx).also { write(ctx, JSONArray()) } }
        if (items.length() == 0) return
        val keep = JSONArray()
        val now = System.currentTimeMillis()
        for (i in 0 until items.length()) {
            val o = items.optJSONObject(i) ?: continue
            if (accountEpoch != AckQueue.generation(ctx)) return
            val storedEpoch = o.optLong("account_epoch", -1L)
            if (storedEpoch >= 0 && storedEpoch != accountEpoch) continue
            val attempts = o.optInt("attempts", 0)
            if (!BackgroundAuthRules.keepPending(now, o.optLong("created", 0L), attempts)) continue
            val body = o.optJSONObject("body") ?: continue
            if (storedEpoch < 0) {
                when (BackendSync.legacyPendingOwner(ctx, body)) {
                    BackgroundAuthRules.Outcome.OK -> o.put("account_epoch", accountEpoch)
                    BackgroundAuthRules.Outcome.DROP -> continue
                    else -> { keep.put(o.put("attempts", attempts + 1)); continue }
                }
            }
            if (accountEpoch != AckQueue.generation(ctx)) return
            // Old queued bodies can carry a pre-gate batch; strip it without altering the original observation.
            if (!ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED) {
                body.remove("native_observations"); body.remove("diagnostic_observations")
                body.optJSONObject("device_info")?.apply { remove("native_observations"); remove("diagnostic_observations") }
                body.optJSONObject("extra")?.apply { remove("native_observations"); remove("diagnostic_observations") }
            }
            when (BackendSync.authedPost(ctx, o.optString("endpoint"), body)) {
                BackgroundAuthRules.Outcome.OK, BackgroundAuthRules.Outcome.DROP -> {}
                else -> keep.put(o.put("attempts", attempts + 1))
            }
        }
        WorkerLog.add(ctx, "AUTHQ", "flushed ${items.length()} kept ${keep.length()}")
        if (keep.length() > 0) synchronized(lock) {
            if (accountEpoch != AckQueue.generation(ctx)) return
            val cur = read(ctx)
            for (i in 0 until cur.length()) keep.put(cur.get(i))
            write(ctx, keep)
        }
    }

    fun clear(ctx: Context) { synchronized(lock) { write(ctx, JSONArray()) } }

    private fun read(ctx: Context): JSONArray = try {
        JSONArray(ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"))
    } catch (_: Exception) { JSONArray() }

    private fun write(ctx: Context, arr: JSONArray) {
        ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, arr.toString()).apply()
    }
}
