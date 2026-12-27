package app.didisnow.worker

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

/**
 * offer-v2 (live Admin contract, mirrors src/lib/offerV2.ts):
 * try_accept_booking_v2 / reject_booking_offer_v2 (p_booking_id, p_booking_request_id, p_offer_generation int).
 * The generation is read for the worker's own request row; a server deadline later
 * than the tapped one means a newer generation, so the tap is refused as offer-closed.
 * A failed read returns null and the legacy endpoint (still server-validated) is used.
 */
object OfferV2 {
    const val ENABLED = true
    const val ACCEPT_RPC = "try_accept_booking_v2"
    const val REJECT_RPC = "reject_booking_offer_v2"

    data class Identity(val requestId: String, val generation: Int)

    class OlderGeneration : IllegalStateException("Server rejected: offer-closed")

    /** Pure: identity from a booking_requests row, or null. Throws OlderGeneration for a stale tap. */
    @JvmStatic
    fun fromRow(row: JSONObject?, tappedDeadlineSec: Long, expectedGeneration: Int? = null): Identity? {
        if (!ENABLED || row == null) return null
        val serverSec = parseSec(row.optString("timeout_at", ""))
        if (tappedDeadlineSec > 0 && serverSec > 0 && serverSec - tappedDeadlineSec > 1) throw OlderGeneration()
        val id = OfferAcceptanceContract.uuidOrNull(row.opt("id")) ?: return null
        val gen = row.opt("offer_generation")
        val g = if (gen is Int) gen else if (gen is Long && gen in 1..Int.MAX_VALUE) gen.toInt() else return null
        if (expectedGeneration != null && expectedGeneration != g) throw OlderGeneration()
        return if (g >= 1) Identity(id, g) else null
    }

    fun lookup(base: String, apiKey: String, jwt: String, bookingId: String, requestId: String?, tappedDeadlineSec: Long, expectedGeneration: Int? = null): Identity? {
        if (!ENABLED || OfferAcceptanceContract.uuidOrNull(bookingId) == null) return null
        val enc = { v: String -> URLEncoder.encode(v, "UTF-8") }
        var q = "booking_id=eq.${enc(bookingId)}&select=id,timeout_at,offer_generation&order=created_at.desc&limit=1"
        val rid = OfferAcceptanceContract.uuidOrNull(requestId)
        if (rid != null) q += "&id=eq.${enc(rid)}"
        val body = try {
            val c = URL("$base/rest/v1/booking_requests?$q").openConnection() as HttpURLConnection
            try {
                c.connectTimeout = 6000; c.readTimeout = 6000
                c.setRequestProperty("apikey", apiKey)
                c.setRequestProperty("Authorization", "Bearer $jwt")
                if (c.responseCode !in 200..299) return null
                c.inputStream.bufferedReader().use { it.readText() }
            } finally { c.disconnect() }
        } catch (e: Exception) { return null }
        val row = try { JSONArray(body).optJSONObject(0) } catch (e: Exception) { null }
        val identity = fromRow(row, tappedDeadlineSec)
        if (expectedGeneration != null && identity?.generation != expectedGeneration) throw OlderGeneration()
        return identity
    }

    @JvmStatic
    fun payload(bookingId: String, id: Identity?): String =
        if (id == null) JSONObject().put("p_booking_id", bookingId).toString()
        else JSONObject().put("p_booking_id", bookingId).put("p_booking_request_id", id.requestId)
            .put("p_offer_generation", id.generation).toString()

    private fun parseSec(v: String): Long = try { if (v.isBlank()) 0 else Instant.parse(v.replace(" ", "T").let { if (it.matches(Regex(".*[+-]\\d\\d$"))) "$it:00" else it }).epochSecond } catch (e: Exception) {
        try { java.time.OffsetDateTime.parse(v.replace(" ", "T")).toEpochSecond() } catch (e2: Exception) { 0 }
    }
}
