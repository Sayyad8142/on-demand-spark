package app.didisnow.worker

/**
 * Builds the only scripts native code may run in the WebView. Every value from an
 * intent, broadcast or stored preference is allowlisted/validated, then encoded as a
 * JSON string literal, so it can never become executable script.
 */
object NativeEventScript {
    private val UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    val ALLOWED_SCREENS = setOf("home", "payouts", "account-details", "test-booking", "bookings", "booking_requests")

    @JvmStatic fun safeId(raw: String?): String = raw?.takeIf { UUID.matches(it) }?.lowercase() ?: ""
    @JvmStatic fun safeScreen(raw: String?): String? = if (raw == "payout_history") "payouts" else raw?.takeIf { it in ALLOWED_SCREENS }

    /** JSON string literal: quotes, backslashes, control chars and U+2028/2029 escaped. */
    @JvmStatic fun jsonString(value: String): String {
        val sb = StringBuilder("\"")
        for (c in value) when {
            c == '"' -> sb.append("\\\"")
            c == '\\' -> sb.append("\\\\")
            c == '<' -> sb.append("\\u003c")
            c.code < 0x20 || c == '\u2028' || c == '\u2029' -> sb.append(String.format("\\u%04x", c.code))
            else -> sb.append(c)
        }
        return sb.append('"').toString()
    }

    /** Null when the screen is not allowlisted: nothing is dispatched. */
    @JvmStatic fun navigate(screen: String?, bookingId: String?, payoutId: String?): String? {
        val s = safeScreen(screen) ?: return null
        if (s == "payouts") {
            val detail = "{screen:${jsonString(s)},payoutId:${jsonString(safeId(payoutId))}}"
            return "window.__pendingPayoutNavigation=$detail;window.dispatchEvent(new CustomEvent('native:navigate',{detail:window.__pendingPayoutNavigation}));"
        }
        return "window.dispatchEvent(new CustomEvent('native:navigate',{detail:{screen:${jsonString(s)},bookingId:${jsonString(safeId(bookingId))},payoutId:${jsonString(safeId(payoutId))}}}));"
    }

    @JvmStatic fun cancelled(bookingId: String?): String? {
        val id = safeId(bookingId).ifEmpty { return null }
        return "window.dispatchEvent(new CustomEvent('bookingCancelledAlert',{detail:{bookingId:${jsonString(id)},source:'native'}}));"
    }

    @JvmStatic fun reassigned(bookingId: String?): String? {
        val id = safeId(bookingId).ifEmpty { return null }
        return "window.postMessage({type:'BOOKING_REASSIGNED',bookingId:${jsonString(id)}},'*');"
    }
}
