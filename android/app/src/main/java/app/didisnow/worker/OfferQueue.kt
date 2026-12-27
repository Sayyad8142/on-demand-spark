package app.didisnow.worker

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * FIFO booking-offer queue.
 *
 * ONE visible offer at a time + a persisted FIFO queue behind it.
 *
 * - Every actionable BOOKING_ALERT (native FCM path, JS/Capacitor path, polling
 *   fallback path) is enqueued here first, deduplicated by the authoritative
 *   offer identity (booking_request_id, falling back to booking_id).
 * - The overlay shows the head of the queue; additional offers wait.
 * - On accept / reject / expiry / dismissal the overlay drains the queue and
 *   shows the next STILL-VALID offer immediately.
 * - Offers are persisted in SharedPreferences so a recreated process can
 *   recover still-valid offers. Access tokens are never persisted here.
 *
 * This queue is a delivery/presentation mechanism only. Backend acceptance
 * (accept_booking_authoritative) remains the single source of truth.
 */
object OfferQueue {
    private const val TAG = "OfferQueue"
    private const val PREFS = "booking_offer_queue"
    private const val KEY_QUEUE = "queue_v1"
    private const val KEY_ACTIVE = "active_key"
    private const val KEY_BUSY_UNTIL = "local_busy_until_ms"
    private const val KEY_TAKEN = "taken_bookings_v1"
    private const val KEY_ACCEPTING_ID = "accepting_booking_id"
    private const val KEY_ACCEPTING_AT = "accepting_started_at"
    private const val KEY_ACCEPTED_ID = "accepted_booking_id"
    private const val KEY_ACCEPTED_AT = "accepted_at"
    private const val KEY_RETIRED = "retired_offers_v1"

    /** How long one acceptance attempt may hold the single-flight claim. */
    // Covers bounded refresh + preflight + acceptance + read-only recovery.
    private const val ACCEPT_CLAIM_TTL_MS = 90_000L

    /** How long a booking stays remembered as "taken by another worker". */
    private const val TAKEN_TTL_MS = 30 * 60 * 1000L

    /** Local busy suppression window after a confirmed acceptance. */
    private const val BUSY_WINDOW_MS = 10 * 60 * 1000L

    /** Hard cap so a broken backend can never grow prefs unbounded. */
    private const val MAX_ENTRIES = 20

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    // ---------------------------------------------------------------- identity

    fun keyOf(offer: JSONObject): String {
        val req = offer.optString("booking_request_id", "")
        val expires = offer.optLong("expires_at", 0L)
        val deadline = expires
        val identity = if (req.isNotBlank()) "req:$req" else "bkg:${offer.optString("booking_id", "")}"
        return "$identity:$deadline" + offer.optString("offer_generation").toIntOrNull()?.let { ":g:$it" }.orEmpty()
    }

    fun bookingIdOf(offer: JSONObject): String = offer.optString("booking_id", "")

    enum class EnqueueResult { ADDED, REPLACED, DUPLICATE, REJECTED }

    /** Only a later server deadline may replace a live generation of the same booking. */
    fun isNewerGeneration(incoming: JSONObject, existing: JSONObject): Boolean {
        val incomingDeadline = incoming.optLong("expires_at", 0L)
        val existingDeadline = existing.optLong("expires_at", 0L)
        if (incomingDeadline <= 0L) return false
        val incomingGeneration = incoming.optString("offer_generation").toIntOrNull()
        val existingGeneration = existing.optString("offer_generation").toIntOrNull()
        if (incomingGeneration != null && existingGeneration != null && incomingGeneration != existingGeneration) return incomingGeneration > existingGeneration
        if (isExpired(existing)) return true
        return existingDeadline > 0L && incomingDeadline > existingDeadline
    }

    fun notificationIdFor(bookingId: String?): Int =
        if (bookingId.isNullOrEmpty()) 12345 else bookingId.hashCode()

    // ------------------------------------------------------------- conversions

    /** Builds a persistable offer record from an incoming service/activity Intent. */
    fun offerFromIntent(intent: Intent?): JSONObject? {
        if (intent == null) return null
        val bookingId = intent.getStringExtra("booking_id") ?: return null
        if (bookingId.isBlank()) return null
        return JSONObject().apply {
            put("booking_id", bookingId)
            put("booking_request_id", intent.getStringExtra("booking_request_id") ?: "")
            OfferAcceptanceContract.uuidOrNull(intent.getStringExtra("offer_id"))?.let { put("offer_id", it) }
            OfferAcceptanceContract.generationOrNull(intent.getStringExtra("offer_generation"),
                intent.getStringExtra("offer_id") ?: intent.getStringExtra("booking_request_id"))?.let { put("offer_generation", it) }
            intent.getStringExtra("offer_generation")?.toIntOrNull()?.takeIf { it > 0 }?.let { put("offer_generation", it.toString()) }
            put("booking_type", intent.getStringExtra("booking_type") ?: "instant")
            put("customer_name", intent.getStringExtra("customer_name") ?: "New Customer")
            put("community", intent.getStringExtra("community") ?: "")
            put("service_type", intent.getStringExtra("service_type") ?: "")
            put("flat_no", intent.getStringExtra("flat_no") ?: "")
            put("building_name", intent.getStringExtra("building_name") ?: "")
            put("price_inr", intent.getIntExtra("price_inr", 0))
            put("scheduled_date", intent.getStringExtra("scheduled_date") ?: "")
            put("scheduled_time", intent.getStringExtra("scheduled_time") ?: "")
            put("prealert_sent", intent.getBooleanExtra("prealert_sent", false))
            put("expires_at", intent.getLongExtra("expires_at", 0L))
            put("sent_at", intent.getLongExtra("sent_at", 0L))
            put("ttl_seconds", intent.getIntExtra("ttl_seconds", OfferTimer.DEFAULT_TTL_SECONDS))
            put("delivery_retry", intent.getBooleanExtra("delivery_retry", false))
            put("suppress_alert_sound", intent.getBooleanExtra("suppress_alert_sound", false))
            put("queued_at_sec", System.currentTimeMillis() / 1000)
            // Phase 1: keep the signed ack_token with its offer so ACKs after a
            // process restart still authenticate. App-private prefs only; never logged.
            intent.getStringExtra("ack_token")?.takeIf { it.isNotBlank() }?.let { put("ack_token", it) }
        }
    }

    /** Rebuilds a "show" Intent for the overlay service from a queued offer. */
    fun toServiceIntent(ctx: Context, offer: JSONObject): Intent =
        applyExtras(Intent(ctx, BookingOverlayService::class.java), offer)

    /** Rebuilds a full-screen fallback Activity Intent from a queued offer. */
    fun toActivityIntent(ctx: Context, offer: JSONObject): Intent =
        applyExtras(Intent(ctx, BookingAlertActivity::class.java), offer).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }

    /** Reopening/duplicate delivery retains the persisted live offer's deadline. */
    @Synchronized
    fun preserveLiveIntent(ctx: Context, intent: Intent) {
        val id = intent.getStringExtra("booking_id") ?: return
        val original = find(ctx, id) ?: return
        val incoming = offerFromIntent(intent)
        if (!isExpired(original) && !isRetired(ctx, original)) {
            // A reopened server generation keeps its newer deadline and token.
            if (incoming != null && isNewerGeneration(incoming, original)) return
            val suppressEffects = intent.getBooleanExtra("suppress_alert_sound", false)
            intent.removeExtra("ack_token")
            applyExtras(intent, original)
            if (suppressEffects) intent.putExtra("suppress_alert_sound", true)
        }
    }

    private fun applyExtras(intent: Intent, offer: JSONObject): Intent = intent.apply {
        putExtra("mode", "show")
        putExtra("actionable", "true")
        putExtra("booking_id", offer.optString("booking_id"))
        offer.optString("booking_request_id").takeIf { it.isNotBlank() }
            ?.let { putExtra("booking_request_id", it) }
        OfferAcceptanceContract.uuidOrNull(offer.opt("offer_id"))?.let { putExtra("offer_id", it) }
        OfferAcceptanceContract.generationOrNull(offer.opt("offer_generation"),
            OfferAcceptanceContract.uuidOrNull(offer.opt("offer_id")) ?: offer.optString("booking_request_id"))?.let { putExtra("offer_generation", it) }
        offer.optString("offer_generation").toIntOrNull()?.takeIf { it > 0 }?.let { putExtra("offer_generation", it.toString()) }
        putExtra("booking_type", offer.optString("booking_type", "instant"))
        putExtra("customer_name", offer.optString("customer_name", "New Customer"))
        putExtra("community", offer.optString("community"))
        putExtra("service_type", offer.optString("service_type"))
        putExtra("flat_no", offer.optString("flat_no"))
        putExtra("building_name", offer.optString("building_name"))
        putExtra("price_inr", offer.optInt("price_inr", 0))
        putExtra("scheduled_date", offer.optString("scheduled_date"))
        putExtra("scheduled_time", offer.optString("scheduled_time"))
        putExtra("prealert_sent", offer.optBoolean("prealert_sent", false))
        putExtra("expires_at", offer.optLong("expires_at", 0L))
        putExtra("sent_at", offer.optLong("sent_at", 0L))
        putExtra("ttl_seconds", offer.optInt("ttl_seconds", OfferTimer.DEFAULT_TTL_SECONDS))
        putExtra("delivery_retry", offer.optBoolean("delivery_retry", false))
        putExtra("suppress_alert_sound", offer.optBoolean("suppress_alert_sound", false))
        offer.optString("ack_token").takeIf { it.isNotBlank() && !AckQueue.isTokenExpired(it) }
            ?.let { putExtra("ack_token", it) }
        putExtra("from_queue", true)
    }

    // ------------------------------------------------------------------ expiry

    /** True when the offer's ORIGINAL backend expiry has already passed. */
    fun isExpired(offer: JSONObject): Boolean {
        val now = System.currentTimeMillis() / 1000
        val expiresAt = offer.optLong("expires_at", 0L)
        return expiresAt <= 0L || (OfferTimer.knownRemaining(expiresAt, bookingIdOf(offer), offer.optString("booking_request_id"))?.let { it <= 0 } ?: (now >= expiresAt))
    }

    // ------------------------------------------------------------------- state

    @Synchronized
    private fun read(ctx: Context): MutableList<JSONObject> {
        val raw = prefs(ctx).getString(KEY_QUEUE, "[]") ?: "[]"
        val out = mutableListOf<JSONObject>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.let { out.add(it) }
        } catch (e: Exception) {
            Log.e(TAG, "queue parse failed, resetting", e)
        }
        return out
    }

    @Synchronized
    private fun write(ctx: Context, items: List<JSONObject>) {
        val arr = JSONArray()
        items.takeLast(MAX_ENTRIES).forEach { arr.put(it) }
        prefs(ctx).edit().putString(KEY_QUEUE, arr.toString()).apply()
    }

    // ------------------------------------------------- taken (already assigned)

    /**
     * Bookings that the backend has already assigned to somebody else.
     *
     * Recorded so a delayed FCM/tray/queue replay can never reopen a fresh
     * 60s popup for a booking that is gone. Purely local UX bookkeeping —
     * backend acceptance remains the single source of truth.
     */
    @Synchronized
    fun markTaken(ctx: Context, bookingId: String?) {
        if (bookingId.isNullOrBlank()) return
        // NEVER mark a booking this device is accepting / has just accepted as
        // "taken by another worker" — that is our own assignment.
        if (isAcceptInFlight(ctx, bookingId) || isAcceptedByMe(ctx, bookingId)) {
            Log.d(TAG, "🛡️ ignoring markTaken for own acceptance booking_id=$bookingId")
            return
        }
        val map = readTaken(ctx)
        map.put(bookingId, System.currentTimeMillis())
        writeTaken(ctx, map)
        Log.d(TAG, "🚫 booking marked taken booking_id=$bookingId")
    }

    @Synchronized
    fun isTaken(ctx: Context, bookingId: String?): Boolean {
        if (bookingId.isNullOrBlank()) return false
        val ts = readTaken(ctx).optLong(bookingId, 0L)
        return ts > 0L && System.currentTimeMillis() - ts < TAKEN_TTL_MS
    }

    private fun readTaken(ctx: Context): JSONObject {
        val raw = prefs(ctx).getString(KEY_TAKEN, "{}") ?: "{}"
        return try { JSONObject(raw) } catch (e: Exception) { JSONObject() }
    }

    private fun writeTaken(ctx: Context, map: JSONObject) {
        // Drop expired entries so prefs can never grow unbounded.
        val now = System.currentTimeMillis()
        val cleaned = JSONObject()
        val keys = map.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val ts = map.optLong(k, 0L)
            if (now - ts < TAKEN_TTL_MS) cleaned.put(k, ts)
        }
        prefs(ctx).edit().putString(KEY_TAKEN, cleaned.toString()).apply()
    }

    // -------------------------------------------------- acceptance single-flight

    /**
     * Process-wide acceptance claim.
     *
     * Only ONE acceptance attempt per booking may run on this device, no matter
     * which surface started it (overlay service, full-screen activity, web UI).
     * Persisted so the claim survives a service/activity recreation.
     * Backend acceptance remains the single source of truth — this only stops
     * duplicate requests and stops competing callbacks (2s poller, realtime,
     * countdown, queue drain) from treating our own accept as a loss.
     */
    @Synchronized
    fun beginAcceptance(ctx: Context, bookingId: String?): Boolean {
        if (bookingId.isNullOrBlank()) return false
        if (isAcceptInFlight(ctx, null)) {
            Log.d(TAG, "↩️ acceptance already in flight booking_id=$bookingId")
            return false
        }
        prefs(ctx).edit()
            .putString(KEY_ACCEPTING_ID, bookingId)
            .putLong(KEY_ACCEPTING_AT, System.currentTimeMillis())
            .apply()
        Log.d(TAG, "🔐 acceptance claimed booking_id=$bookingId")
        return true
    }

    @Synchronized
    fun isAcceptInFlight(ctx: Context, bookingId: String?): Boolean {
        val id = prefs(ctx).getString(KEY_ACCEPTING_ID, null) ?: return false
        val at = prefs(ctx).getLong(KEY_ACCEPTING_AT, 0L)
        if (System.currentTimeMillis() - at > ACCEPT_CLAIM_TTL_MS) return false
        return bookingId.isNullOrBlank() || id == bookingId
    }

    /** Releases the claim (failed accept, or after the result is handled). */
    @Synchronized
    fun endAcceptance(ctx: Context, bookingId: String?) {
        val id = prefs(ctx).getString(KEY_ACCEPTING_ID, null)
        if (id != null && (bookingId.isNullOrBlank() || id == bookingId)) {
            prefs(ctx).edit().remove(KEY_ACCEPTING_ID).remove(KEY_ACCEPTING_AT).apply()
            Log.d(TAG, "🔓 acceptance claim released booking_id=$id")
        }
    }

    /** Backend confirmed WE won this booking. */
    @Synchronized
    fun markAcceptedByMe(ctx: Context, bookingId: String?) {
        if (bookingId.isNullOrBlank()) return
        prefs(ctx).edit()
            .putString(KEY_ACCEPTED_ID, bookingId)
            .putLong(KEY_ACCEPTED_AT, System.currentTimeMillis())
            .apply()
        Log.d(TAG, "🏆 acceptance confirmed for this device booking_id=$bookingId")
    }

    @Synchronized
    fun isAcceptedByMe(ctx: Context, bookingId: String?): Boolean {
        if (bookingId.isNullOrBlank()) return false
        val id = prefs(ctx).getString(KEY_ACCEPTED_ID, null) ?: return false
        val at = prefs(ctx).getLong(KEY_ACCEPTED_AT, 0L)
        return id == bookingId && System.currentTimeMillis() - at < BUSY_WINDOW_MS
    }

    /** Adds an offer if not already queued. Returns true when newly added or replaced. */
    @Synchronized
    fun enqueue(ctx: Context, offer: JSONObject): Boolean =
        enqueueDetailed(ctx, offer).let { it == EnqueueResult.ADDED || it == EnqueueResult.REPLACED }

    /**
     * Exact duplicates are ignored. Admin's unacknowledged recovery reopens the
     * SAME request with a later server deadline, so that generation replaces the
     * expired/stale local generation instead of being suppressed by booking ID.
     */
    @Synchronized
    fun enqueueDetailed(ctx: Context, offer: JSONObject): EnqueueResult {
        val key = keyOf(offer)
        val bookingId = bookingIdOf(offer)
        if (isRetired(ctx, offer) || isExpired(offer) || isAcceptedByMe(ctx, bookingId)) return EnqueueResult.REJECTED
        if (isAcceptInFlight(ctx, bookingId)) return EnqueueResult.DUPLICATE
        if (isTaken(ctx, bookingId)) {
            Log.d(TAG, "🚫 offer not queued — booking already assigned elsewhere: $bookingId")
            cancelNotification(ctx, bookingId)
            return EnqueueResult.REJECTED
        }
        val items = read(ctx).filterNot { it.optLong("expires_at", 0) <= 0 || OfferTimer.knownRemaining(it.optLong("expires_at", 0), bookingIdOf(it), it.optString("booking_request_id")) == 0 }.toMutableList()
        if (items.any { keyOf(it) == key }) {
            Log.d(TAG, "↩️ duplicate offer ignored key=$key booking_id=$bookingId")
            return EnqueueResult.DUPLICATE
        }
        val existingIndex = items.indexOfFirst { bookingId.isNotBlank() && bookingIdOf(it) == bookingId }
        if (existingIndex >= 0) {
            val existing = items[existingIndex]
            if (!isNewerGeneration(offer, existing)) {
                Log.d(TAG, "↩️ older/equal booking generation ignored booking_id=$bookingId")
                return EnqueueResult.DUPLICATE
            }
            items[existingIndex] = offer
            write(ctx, items)
            val store = prefs(ctx)
            if (store.getString(KEY_ACTIVE, null) == keyOf(existing)) {
                store.edit().putString(KEY_ACTIVE, key).apply()
            }
            Log.d(TAG, "🔁 replaced server offer generation booking_id=$bookingId")
            return EnqueueResult.REPLACED
        }
        items.add(offer)
        write(ctx, items)
        Log.d(TAG, "➕ queued offer key=$key booking_id=$bookingId size=${items.size}")
        return EnqueueResult.ADDED
    }

    @Synchronized
    fun contains(ctx: Context, bookingId: String): Boolean =
        read(ctx).any { bookingIdOf(it) == bookingId }

    @Synchronized
    fun remove(ctx: Context, bookingId: String?, requestId: String? = null) {
        if (bookingId.isNullOrBlank() && requestId.isNullOrBlank()) return
        val items = read(ctx)
        val kept = items.filterNot {
            (!bookingId.isNullOrBlank() && bookingIdOf(it) == bookingId) ||
                (!requestId.isNullOrBlank() && it.optString("booking_request_id") == requestId)
        }
        val retired = readRetired(ctx)
        items.filter { it !in kept }.forEach { retired.put(keyOf(it), System.currentTimeMillis()) }
        prefs(ctx).edit().putString(KEY_RETIRED, retired.toString()).apply()
        if (kept.size != items.size) {
            write(ctx, kept)
            Log.d(TAG, "➖ removed offer booking_id=$bookingId remaining=${kept.size}")
        }
    }

    @Synchronized
    fun find(ctx: Context, bookingId: String): JSONObject? =
        read(ctx).firstOrNull { bookingIdOf(it) == bookingId }

    /** A request closure may never remove a later server expiry generation. */
    @Synchronized
    fun retireGeneration(ctx: Context, bookingId: String, deadline: Long) {
        if (deadline <= 0L) return
        val items = read(ctx)
        val removed = items.filter { bookingIdOf(it) == bookingId && it.optLong("expires_at") <= deadline }
        val retired = readRetired(ctx)
        removed.forEach { retired.put(keyOf(it), System.currentTimeMillis()) }
        prefs(ctx).edit().putString(KEY_RETIRED, retired.toString()).apply()
        write(ctx, items.filter { it !in removed })
        if (removed.isNotEmpty() && read(ctx).none { bookingIdOf(it) == bookingId }) cancelNotification(ctx, bookingId)
    }

    // Remember retired OFFER identities, not booking IDs: a later server offer
    // with a different request id remains independent. Bounded replay cache.
    private fun readRetired(ctx: Context): JSONObject {
        val raw = try { JSONObject(prefs(ctx).getString(KEY_RETIRED, "{}") ?: "{}") }
            catch (_: Exception) { JSONObject() }
        val clean = JSONObject()
        val now = System.currentTimeMillis()
        raw.keys().forEach { key ->
            if (now - raw.optLong(key) < TAKEN_TTL_MS) clean.put(key, raw.optLong(key))
        }
        return clean
    }

    @Synchronized
    fun isRetired(ctx: Context, offer: JSONObject): Boolean = readRetired(ctx).has(keyOf(offer))

    /** The offer currently displayed (kept in the queue for crash recovery). */
    @Synchronized
    fun setActive(ctx: Context, offer: JSONObject?) {
        prefs(ctx).edit().apply {
            if (offer == null) remove(KEY_ACTIVE) else putString(KEY_ACTIVE, keyOf(offer))
        }.apply()
    }

    /**
     * Pops the next still-valid offer, discarding expired ones on the way.
     * Expired offers get a queue-specific failure ack so telemetry stays honest.
     */
    @Synchronized
    fun nextValid(ctx: Context): JSONObject? {
        val activeKey = prefs(ctx).getString(KEY_ACTIVE, null)
        val items = read(ctx)
        var chosen: JSONObject? = null
        val kept = mutableListOf<JSONObject>()
        for (offer in items) {
            if (chosen != null) { kept.add(offer); continue }
            if (activeKey != null && keyOf(offer) == activeKey) continue // finished offer
            if (isTaken(ctx, bookingIdOf(offer))) {
                Log.d(TAG, "🚫 discarding queued offer assigned elsewhere booking_id=${bookingIdOf(offer)}")
                cancelNotification(ctx, bookingIdOf(offer))
                continue
            }
            if (offer.optLong("expires_at", 0) <= 0 || OfferTimer.knownRemaining(offer.optLong("expires_at", 0), bookingIdOf(offer), offer.optString("booking_request_id")) == 0) {
                Log.d(TAG, "🗑️ discarding expired queued offer booking_id=${bookingIdOf(offer)}")
                BackendSync.ackFailureAsync(
                    ctx.applicationContext,
                    bookingIdOf(offer),
                    "offer_queued_expired",
                    offer.optString("booking_request_id").takeIf { it.isNotBlank() },
                )
                cancelNotification(ctx, bookingIdOf(offer))
                continue
            }
            chosen = offer
            kept.add(offer)
        }
        write(ctx, kept)
        prefs(ctx).edit().remove(KEY_ACTIVE).apply()
        if (chosen != null) Log.d(TAG, "⏭️ next valid offer booking_id=${bookingIdOf(chosen)}")
        return chosen
    }

    /** Clears every queued offer and cancels their tray notifications. */
    @Synchronized
    fun clearAll(ctx: Context, reason: String) {
        val items = read(ctx)
        items.forEach { cancelNotification(ctx, bookingIdOf(it)) }
        prefs(ctx).edit().remove(KEY_QUEUE).remove(KEY_ACTIVE).apply()
        if (items.isNotEmpty()) Log.d(TAG, "🧹 cleared ${items.size} queued offers ($reason)")
    }

    /**
     * Read-only: true while any offer is on screen or still waiting and unexpired.
     * Used to refuse OTA activation (never changes the queue).
     */
    @Synchronized
    fun hasLiveOffer(ctx: Context): Boolean {
        if (prefs(ctx).getString(KEY_ACTIVE, null) != null) return true
        return read(ctx).any { !isExpired(it) && !isTaken(ctx, bookingIdOf(it)) }
    }

    // -------------------------------------------------------------- busy state

    fun markLocallyBusy(ctx: Context) {
        prefs(ctx).edit().putLong(KEY_BUSY_UNTIL, System.currentTimeMillis() + BUSY_WINDOW_MS).apply()
        Log.d(TAG, "🔒 worker marked locally busy")
    }

    fun clearLocallyBusy(ctx: Context) {
        prefs(ctx).edit().remove(KEY_BUSY_UNTIL).apply()
    }

    /** Called when the server ends a booking for this worker: BOOKING_CANCELLED / BOOKING_REASSIGNED push, or a server-read completion/cancellation via OverlayPlugin.releaseEndedBooking.
     * An old cancellation must never release a newer accepted booking's lock.
     */
    @Synchronized
    fun releaseEndedBooking(ctx: Context, bookingId: String?) {
        if (bookingId.isNullOrBlank()) return
        val store = prefs(ctx)
        if (BookingOfferLifecycle.matches(store.getString(KEY_ACCEPTED_ID, null), bookingId)) {
            store.edit().remove(KEY_BUSY_UNTIL).remove(KEY_ACCEPTED_ID).remove(KEY_ACCEPTED_AT).apply()
            Log.d(TAG, "🔓 Server ended accepted booking; local suppression released booking_id=$bookingId")
        }
        endAcceptance(ctx, bookingId)
        remove(ctx, bookingId)
        val activeKey = store.getString(KEY_ACTIVE, null)
        if (activeKey == "bkg:$bookingId" || activeKey != null && read(ctx).none { keyOf(it) == activeKey }) {
            store.edit().remove(KEY_ACTIVE).apply()
        }
        cancelNotification(ctx, bookingId)
    }

    /** Read-only: an accepted booking whose lock the server has not yet ended (active job). */
    fun hasAcceptedBooking(ctx: Context): Boolean = prefs(ctx).getString(KEY_ACCEPTED_ID, null) != null

    fun isLocallyBusy(ctx: Context): Boolean =
        prefs(ctx).getLong(KEY_BUSY_UNTIL, 0L) > System.currentTimeMillis()

    // ----------------------------------------------------------- notifications

    fun cancelNotification(ctx: Context, bookingId: String?) {
        if (bookingId.isNullOrBlank()) return
        try {
            val nm = ctx.applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.cancel(notificationIdFor(bookingId))
            Log.d(TAG, "🔕 cancelled tray notification for booking_id=$bookingId")
        } catch (e: Exception) {
            Log.w(TAG, "cancelNotification failed", e)
        }
    }
}
