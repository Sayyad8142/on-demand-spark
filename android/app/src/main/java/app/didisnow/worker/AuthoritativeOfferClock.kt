package app.didisnow.worker

/** Pure conservative server-time lease. Device wall clock never authorizes display. */
object AuthoritativeOfferClock {
    fun remaining(expiryMillis: Long, serverMillis: Long, started: Long, checked: Long): Long {
        if (serverMillis <= 0 || expiryMillis <= 0 || checked < started) return 0
        return (expiryMillis - serverMillis - (checked - started) - 1000L).coerceAtLeast(0)
    }
    fun left(remaining: Long, checked: Long, now: Long): Long =
        if (now < checked) 0 else (remaining - (now - checked)).coerceAtLeast(0)
}