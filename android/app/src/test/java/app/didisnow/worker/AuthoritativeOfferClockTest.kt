package app.didisnow.worker

import org.junit.Assert.*
import org.junit.Test

class AuthoritativeOfferClockTest {
    @Test fun serverTimeIgnoresIncorrectDeviceClockAndNeverExtendsDeadline() {
        repeat(120) { i ->
            val server = 1_800_000_000_000L
            val expiry = if (i % 2 == 0) server + 60_000 else server - 28 * 60_000
            val left = AuthoritativeOfferClock.remaining(expiry, server, 2000, 2250)
            assertEquals(if (i % 2 == 0) 58_750L else 0L, left)
            assertEquals((left - 5000).coerceAtLeast(0), AuthoritativeOfferClock.left(left, 2250, 7250))
        }
    }
    @Test fun missingServerTimeAndMonotonicResetCannotAuthorizeDisplay() {
        assertEquals(0L, AuthoritativeOfferClock.remaining(99_000, 0, 0, 20))
        assertEquals(0L, AuthoritativeOfferClock.remaining(99_000, 50_000, 20, 0))
        assertEquals(0L, AuthoritativeOfferClock.left(50_000, 20, 0))
    }
    @Test fun slowValidationConsumesTheOriginalWindow() {
        assertEquals(0L, AuthoritativeOfferClock.remaining(60_000, 1000, 0, 60_000))
        assertEquals(358_000L, AuthoritativeOfferClock.remaining(360_000, 1000, 0, 0))
    }
}