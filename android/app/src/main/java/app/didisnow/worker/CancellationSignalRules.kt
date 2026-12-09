package app.didisnow.worker

/**
 * A BOOKING_CANCELLED push is only a hint. Native code drops the pending offer and asks
 * the app to re-read the booking; it never releases the active-booking lock, stops
 * Start OTP alarms or claims a cancellation. The notice wording stays neutral.
 */
object CancellationSignalRules {
    /** Kept long enough for a killed app opened later to verify the hint with the server. */
    const val PENDING_SIGNAL_TTL_MS = 24L * 60 * 60 * 1000
    const val NOTICE_TITLE = "Booking update"
    const val NOTICE_TEXT = "Open the app to check this booking."

    @JvmStatic fun isPendingSignalFresh(createdAt: Long, now: Long): Boolean =
        createdAt > 0L && now >= createdAt && now - createdAt <= PENDING_SIGNAL_TTL_MS
}
