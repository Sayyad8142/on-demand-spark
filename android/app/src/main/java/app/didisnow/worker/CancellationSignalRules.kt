package app.didisnow.worker

/**
 * A BOOKING_CANCELLED push is only a hint. Native code drops the pending offer and asks
 * the app to re-read the booking; it never releases the active-booking lock, stops
 * Start OTP alarms or claims a cancellation. The notice wording stays neutral.
 */
object CancellationSignalRules {
    @JvmStatic fun isConfirmed(status: String?, assigned: String?, own: String?): Boolean =
        status == "cancelled" && !own.isNullOrBlank() && assigned == own
    @JvmStatic fun shouldSpeak(completed: Int): Boolean = completed >= 0 && completed < 3

    /** Kept long enough for a killed app opened later to verify the hint with the server. */
    const val PENDING_SIGNAL_TTL_MS = 24L * 60 * 60 * 1000
    const val NOTICE_TITLE = "Booking update"
    const val NOTICE_TEXT = "Open the app to check this booking."

    /** Notice in the worker's chosen app language (Capacitor Preferences "worker_language"). */
    @JvmStatic fun noticeTitle(lang: String?): String = when (lang) {
        "hi" -> "बुकिंग अपडेट"
        "te" -> "బుకింగ్ అప్‌డేట్"
        else -> NOTICE_TITLE
    }
    @JvmStatic fun noticeText(lang: String?): String = when (lang) {
        "hi" -> "इस बुकिंग की जानकारी के लिए ऐप खोलें।"
        "te" -> "ఈ బుకింగ్‌ను చెక్ చేయడానికి యాప్ తెరవండి."
        else -> NOTICE_TEXT
    }

    @JvmStatic fun isPendingSignalFresh(createdAt: Long, now: Long): Boolean =
        createdAt > 0L && now >= createdAt && now - createdAt <= PENDING_SIGNAL_TTL_MS
}
