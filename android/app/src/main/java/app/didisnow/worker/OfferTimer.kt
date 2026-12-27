package app.didisnow.worker

import android.content.Intent
import android.content.Context
import android.os.SystemClock

/** Only authenticated server snapshots authorize display. No FCM expiry is trusted. */
object OfferTimer {
    const val DEFAULT_TTL_SECONDS = 60 // transport compatibility only; never an authorization window
    private data class Lease(val epoch: Long, val booking: String, val request: String, val generation: Int,
        val snapshot: OwnOfferPreflight.Snapshot)
    private val leases = mutableMapOf<String, Lease>()
    private fun key(booking: String, request: String) = "$booking:$request"
    private fun live(lease: Lease): Boolean = NativeAccountLifetime.current(lease.epoch) &&
        AuthoritativeOfferClock.left(lease.snapshot.remainingMillis, lease.snapshot.checkedElapsed, SystemClock.elapsedRealtime()) > 0
    /** Must run off main. One second reuse is memory/account/exact-identity scoped; never persisted. */
    fun recover(ctx: Context, intent: Intent): Boolean { return try {
        val epoch = NativeAccountLifetime.capture()
        val booking = intent.getStringExtra("booking_id")?.takeIf { it.isNotBlank() } ?: return false
        val request = intent.getStringExtra("booking_request_id")?.takeIf { it.isNotBlank() } ?: return false
        val suppliedGeneration = intent.getStringExtra("offer_generation")?.toIntOrNull()
        val suppliedOffer = intent.getStringExtra("offer_id")?.takeIf { it.isNotBlank() }
        if (suppliedOffer != null && suppliedOffer != request) return false
        var lease = synchronized(leases) { leases[key(booking, request)] }
        if (lease == null || !live(lease) || SystemClock.elapsedRealtime() - lease.snapshot.checkedElapsed > 1000L) {
            val jwt = BackendSync.freshSessionJwt(ctx) ?: return false
            val checked = OwnOfferPreflight.snapshot("https://paywwbuqycovjopryele.supabase.co", BackendSync.ANON_KEY_PUBLIC,
                jwt, booking, request)
            val identity = checked.identity ?: return false
            lease = Lease(epoch, booking, request, identity.generation, checked)
            if (!NativeAccountLifetime.current(epoch)) return false
            synchronized(leases) {
                leases.entries.removeAll { !live(it.value) }
                if (leases.size >= 64) leases.clear()
                leases[key(booking, request)] = lease
            }
        }
        if (suppliedGeneration != null && suppliedGeneration != lease.generation) return false
        if (!live(lease)) return false
        intent.putExtra("expires_at", lease.snapshot.deadline)
        intent.putExtra("offer_generation", lease.generation.toString())
        true
    } catch (_: Exception) { false } }

    /** Synchronous proof for tray/UI. Intent extras alone can never supply this proof. */
    fun verified(intent: Intent?): Boolean {
        if (intent == null) return false
        val lease = synchronized(leases) { leases[key(intent.getStringExtra("booking_id") ?: "", intent.getStringExtra("booking_request_id") ?: "")] } ?: return false
        return live(lease) && SystemClock.elapsedRealtime() - lease.snapshot.checkedElapsed <= 1000L &&
            intent.getLongExtra("expires_at", 0) == lease.snapshot.deadline &&
            intent.getStringExtra("offer_generation")?.toIntOrNull() == lease.generation
    }
    fun deadlineFrom(intent: Intent?): Long = if (verified(intent)) intent!!.getLongExtra("expires_at", 0) else 0
    fun knownRemaining(deadline: Long, booking: String? = null, request: String? = null): Int? {
        val matching = synchronized(leases) { leases.values.filter { it.snapshot.deadline == deadline && (booking == null || it.booking == booking) && (request == null || it.request == request) && NativeAccountLifetime.current(it.epoch) } }
        return matching.minOfOrNull { AuthoritativeOfferClock.left(it.snapshot.remainingMillis, it.snapshot.checkedElapsed, SystemClock.elapsedRealtime()).div(1000L).toInt() }
    }
    fun remainingUntil(deadline: Long, booking: String? = null, request: String? = null): Int {
        val matching = synchronized(leases) { leases.values.filter { it.snapshot.deadline == deadline && (booking == null || it.booking == booking) && (request == null || it.request == request) && NativeAccountLifetime.current(it.epoch) } }
        return (matching.minOfOrNull { AuthoritativeOfferClock.left(it.snapshot.remainingMillis, it.snapshot.checkedElapsed, SystemClock.elapsedRealtime()) }?.div(1000L)?.toInt()) ?: 0
    }
    fun remainingSecondsFrom(intent: Intent?): Int = remainingUntil(intent?.getLongExtra("expires_at", 0) ?: 0, intent?.getStringExtra("booking_id"), intent?.getStringExtra("booking_request_id"))
    fun remainingSeconds(expiresAtEpochSec: Long, sentAtEpochSec: Long, ttlSeconds: Int): Int = remainingUntil(expiresAtEpochSec)
}
