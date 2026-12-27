package app.didisnow.worker

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

/** Read-only, using the worker JWT throughout. Never trusts a phone-supplied worker id. */
object OwnOfferPreflight {
    /** Read-only recovery after an unknown result. The JWT is verified by Auth,
     * and the assignment must belong to its worker. No assignment is created. */
    fun assigned(base: String, apiKey: String, jwt: String, bookingId: String): Boolean = try {
        fun read(path: String): String {
            val c = URL("$base$path").openConnection() as HttpURLConnection
            try {
                c.connectTimeout = 3000; c.readTimeout = 3000
                c.setRequestProperty("apikey", apiKey); c.setRequestProperty("Authorization", "Bearer $jwt")
                if (c.responseCode !in 200..299) throw IllegalStateException("Recovery read failed")
                return c.inputStream.bufferedReader().use { it.readText() }
            } finally { c.disconnect() }
        }
        fun enc(v: String) = URLEncoder.encode(v, "UTF-8")
        val uid = JSONObject(read("/auth/v1/user")).getString("id")
        val workers = JSONArray(read("/rest/v1/workers?select=id&user_id=eq.${enc(uid)}&limit=2"))
        if (workers.length() != 1) false else {
            val worker = workers.getJSONObject(0).getString("id")
            val rows = JSONArray(read("/rest/v1/bookings?select=id,worker_id,status&id=eq.${enc(bookingId)}&worker_id=eq.${enc(worker)}&limit=2"))
            val b = rows.optJSONObject(0)
            rows.length() == 1 && b != null && b.optString("id") == bookingId && b.optString("worker_id") == worker
                && b.optString("status") in setOf("assigned", "accepted", "on_the_way", "started", "confirmed", "in_progress")
        }
    } catch (_: Exception) { false }

    fun deadline(base: String, apiKey: String, jwt: String, bookingId: String, requestId: String? = null): Long {
        return snapshot(base, apiKey, jwt, bookingId, requestId).deadline
    }

    data class Snapshot(val deadline: Long, val identity: OfferV2.Identity?, val remainingMillis: Long = 0, val checkedElapsed: Long = android.os.SystemClock.elapsedRealtime())

    /** One JWT-authenticated, RLS-scoped read: the same row supplies expiry and generation. */
    fun snapshot(base: String, apiKey: String, jwt: String, bookingId: String, requestId: String? = null, tappedDeadline: Long = 0, expectedGeneration: Int? = null): Snapshot {
        val started = android.os.SystemClock.elapsedRealtime()
        var serverMillis = 0L
        fun read(path: String): String {
            val connection = URL("$base$path").openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = 4000
                connection.readTimeout = 4000
                connection.setRequestProperty("apikey", apiKey)
                connection.setRequestProperty("Authorization", "Bearer $jwt")
                val code = connection.responseCode
                if (code == 401 || code == 403) throw IllegalStateException("Session expired. Please log in again.")
                if (code !in 200..299) throw IllegalStateException("Network problem checking offer")
                serverMillis = connection.getHeaderFieldDate("Date", 0L)
                return connection.inputStream.bufferedReader().use { it.readText() }
            } finally { connection.disconnect() }
        }
        fun encoded(value: String) = URLEncoder.encode(value, "UTF-8")
        // PostgREST verifies the JWT; deployed booking_requests SELECT RLS
        // restricts rows to workers.user_id=auth.uid(). No supplied worker ID.
        if (OfferAcceptanceContract.FAVORITE_V1_STATUS_ENABLED) return Snapshot(favoriteV1(base, apiKey, jwt, bookingId, requestId), null)
        val requestFilter = requestId?.takeIf { it.isNotBlank() }?.let { "&id=eq.${encoded(it)}" } ?: ""
        val offers = JSONArray(read("/rest/v1/booking_requests?select=id,booking_id,status,timeout_at,offer_generation,bookings!inner(id,status,worker_id,booking_type,prealert_sent)&booking_id=eq.${encoded(bookingId)}$requestFilter&limit=2"))
        if (offers.length() != 1) throw IllegalStateException("not-offered")
        val offer = offers.getJSONObject(0)
        val status = offer.optString("status")
        if (status !in setOf("pending", "sent", "queued")) throw IllegalStateException("not-offered")
        val at = try { Instant.parse(offer.optString("timeout_at")).epochSecond }
            catch (_: Exception) { throw IllegalStateException("Unable to check offer. Please retry.") }
        val booking = offer.optJSONObject("bookings") ?: throw IllegalStateException("not-offered")
        if (offer.optString("booking_id") != bookingId || booking.optString("id") != bookingId) throw IllegalStateException("not-offered")
        if (booking.optString("status") != "pending" || !booking.isNull("worker_id")) throw IllegalStateException("offer-closed")
        if (booking.optString("booking_type") == "scheduled" && !booking.optBoolean("prealert_sent", false)) throw IllegalStateException("Scheduled booking is not open for acceptance yet.")
        val identity = OfferV2.fromRow(offer, tappedDeadline) ?: throw IllegalStateException("not-offered")
        if (expectedGeneration != null && expectedGeneration != identity.generation) throw OfferV2.OlderGeneration()
        if (requestId != null && identity.requestId != requestId) throw IllegalStateException("not-offered")
        val checked = android.os.SystemClock.elapsedRealtime()
        // HTTPS response Date is server time, not a push timestamp. Subtract the
        // entire request duration and Date's second precision: never extend expiry.
        val remaining = AuthoritativeOfferClock.remaining(at * 1000, serverMillis, started, checked)
        if (remaining <= 0) throw IllegalStateException("offer-expired")
        return Snapshot(at, identity, remaining, checked)
    }

    /** favorite-v1 status read: only the booking id is sent; identity comes from the JWT. No legacy fallback. */
    private fun favoriteV1(base: String, apiKey: String, jwt: String, bookingId: String, requestId: String?): Long {
        val connection = URL("$base/rest/v1/rpc/${OfferAcceptanceContract.STATUS_RPC}").openConnection() as HttpURLConnection
        val body = try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 4000
            connection.readTimeout = 4000
            connection.doOutput = true
            connection.setRequestProperty("apikey", apiKey)
            connection.setRequestProperty("Authorization", "Bearer $jwt")
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(JSONObject().put("p_booking_id", bookingId).toString().toByteArray()) }
            val code = connection.responseCode
            if (code == 401 || code == 403) throw IllegalStateException("Session expired. Please log in again.")
            if (code !in 200..299) throw IllegalStateException("Network problem checking offer")
            connection.inputStream.bufferedReader().use { it.readText() }
        } finally { connection.disconnect() }
        val json = try { JSONObject(body) } catch (_: Exception) { throw IllegalStateException("Unable to check offer. Please retry.") }
        fun epoch(key: String) = try { Instant.parse(json.optString(key)).epochSecond } catch (_: Exception) { 0L }
        val actionable = if (json.opt("actionable") is Boolean) json.getBoolean("actionable") else null
        val rawGeneration = json.opt("offer_generation")
        if (rawGeneration != JSONObject.NULL && OfferAcceptanceContract.uuidOrNull(rawGeneration) == null) throw IllegalStateException("not-offered")
        val generation = OfferAcceptanceContract.uuidOrNull(rawGeneration)
        if (!json.has("favorite_state")) throw IllegalStateException("not-offered")
        val favoriteState = if (json.isNull("favorite_state")) null else json.opt("favorite_state") as? String
            ?: throw IllegalStateException("not-offered")
        if (json.has("offer_id") && json.opt("offer_id") != json.opt("request_id")) throw IllegalStateException("not-offered")
        val deadline = OfferAcceptanceContract.favoriteDeadline(
            json.optString("contract_version"), json.optString("booking_id"), bookingId,
            json.optString("request_id"), requestId, generation, json.optString("status"), favoriteState, json.optString("offer_state"), actionable,
            epoch("expires_at"), epoch("server_time"), System.currentTimeMillis() / 1000)
        if (deadline <= 0) throw IllegalStateException(if (actionable == false) "offer-expired" else "not-offered")
        return deadline
    }
}
