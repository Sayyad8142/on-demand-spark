package app.didisnow.worker

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Bounded, account-scoped evidence. No tokens stored here, no service/poller/wake lock. */
object ReconnectReminderLifecycle {
    private const val PREFS = "reconnect_lifecycle_v2"
    private const val MAX_EVENTS = 200
    private const val MAX_AGE = 7L * 24 * 60 * 60 * 1000
    private val flushing = AtomicBoolean(false)
    private val executor = ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(32), ThreadPoolExecutor.DiscardPolicy()).apply { allowCoreThreadTimeOut(true) }
    private val main = Handler(Looper.getMainLooper())
    private val epoch = java.util.concurrent.atomic.AtomicLong(0)
    private val allowed = setOf("device_received", "overlay_displayed", "notification_displayed", "button_clicked", "notification_dismissed", "app_reopened", "token_synchronized", "expired", "failed")
    private fun owner(ctx: Context) = ctx.getSharedPreferences("worker_prefs", Context.MODE_PRIVATE).getString("user_id", null)
    @JvmStatic fun installationId(ctx: Context): String = synchronized(this) {
        val p = ctx.getSharedPreferences("connectivity_installation", Context.MODE_PRIVATE)
        p.getString("id", null) ?: UUID.randomUUID().toString().also { p.edit().putString("id", it).commit() }
    }
    fun body(ctx: Context, id: String, event: String, observed: Long, eventId: String = UUID.randomUUID().toString()) = JSONObject()
        .put("_reminder_id", id).put("_event", event).put("_observed_at", ObservationRules.iso(observed))
        .put("_event_id", eventId).put("_installation_id", installationId(ctx))
    private fun read(ctx: Context): JSONArray = try { JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("events", "[]")) } catch (_: Exception) { JSONArray() }
    private fun save(ctx: Context, a: JSONArray) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("events", a.toString()).commit() }
    @JvmStatic fun enqueue(ctx: Context, id: String, event: String, observed: Long = System.currentTimeMillis()) {
        val account = owner(ctx) ?: return
        if (event !in allowed || NativeEventScript.safeId(id).isEmpty()) return
        synchronized(this) {
            val old = read(ctx); val rows = JSONArray()
            for (k in 0 until old.length()) {
                val r = old.optJSONObject(k) ?: continue
                if (r.optString("owner") == account && System.currentTimeMillis() - r.optLong("observed") < MAX_AGE) {
                    if (r.optString("id") == id && r.optString("event") == event) return
                    rows.put(r)
                }
            }
            if (rows.length() >= MAX_EVENTS) rows.remove(0)
            rows.put(JSONObject().put("owner", account).put("id", id).put("event", event).put("observed", observed).put("event_id", UUID.randomUUID().toString()).put("attempts", 0))
            save(ctx, rows)
        }
        flush(ctx)
    }
    @JvmStatic fun clear(ctx: Context) { epoch.incrementAndGet(); synchronized(this) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().commit() } }
    @JvmStatic fun flush(ctx: Context) {
        if (!flushing.compareAndSet(false, true)) return
        val heldEpoch = epoch.get(); val heldOwner = owner(ctx)
        // The fixed single-thread queue is also bounded, so bursts cannot create one thread per event.
        executor.execute {
            var retry = false
            try {
                val snapshot = synchronized(this) { read(ctx) }
                for (k in 0 until snapshot.length()) {
                    val row = snapshot.optJSONObject(k) ?: continue
                    if (epoch.get() != heldEpoch || heldOwner == null || owner(ctx) != heldOwner) break
                    if (row.optString("owner") != heldOwner || row.optInt("attempts") >= 3 || System.currentTimeMillis() - row.optLong("observed") >= MAX_AGE) continue
                    val jwt = BackendSync.freshSessionJwt(ctx) ?: break
                    if (epoch.get() != heldEpoch || owner(ctx) != heldOwner) break
                    val payload = body(ctx, row.getString("id"), row.getString("event"), row.getLong("observed"), row.getString("event_id"))
                    var code = post(jwt, payload)
                    if (code == 401 && epoch.get() == heldEpoch && owner(ctx) == heldOwner) {
                        val fresh = BackendSync.freshSessionJwt(ctx, forceRefresh = true)
                        if (fresh != null && epoch.get() == heldEpoch && owner(ctx) == heldOwner) code = post(fresh, payload)
                    }
                    synchronized(this) {
                        if (epoch.get() != heldEpoch) return@synchronized
                        val rows = read(ctx); val kept = JSONArray()
                        for (i in 0 until rows.length()) {
                            val r = rows.getJSONObject(i)
                            if (r.optString("event_id") == row.optString("event_id")) {
                                // 2xx only means evidence accepted, never connectivity restored. 4xx final.
                                if (code in 200..299 || code in 400..499) continue
                                r.put("attempts", r.optInt("attempts") + 1)
                                if (r.optInt("attempts") < 3) retry = true
                            }
                            kept.put(r)
                        }
                        save(ctx, kept)
                    }
                }
            } finally { flushing.set(false); if (retry && epoch.get() == heldEpoch) main.postDelayed({ flush(ctx) }, 5_000) }
        }
    }
    private fun post(jwt: String, body: JSONObject): Int {
        val c = URL("https://paywwbuqycovjopryele.supabase.co/rest/v1/rpc/report_reconnect_reminder_event_v2").openConnection() as HttpURLConnection
        return try {
            c.requestMethod = "POST"; c.connectTimeout = 3_000; c.readTimeout = 3_000; c.doOutput = true
            c.setRequestProperty("apikey", BackendSync.ANON_KEY_PUBLIC); c.setRequestProperty("Authorization", "Bearer $jwt"); c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = c.responseCode
            if (code !in 200..299) code else {
                val response = try { JSONObject(c.inputStream.bufferedReader().use { it.readText() }) } catch (_: Exception) { null }
                if (response?.optBoolean("success", false) == true && response?.optString("contract_version") == "worker-connectivity-v2"
                    && response?.optString("installation_id") == body.optString("_installation_id")) code else -1
            }
        } catch (_: Exception) { -1 } finally { c.disconnect() }
    }
}
