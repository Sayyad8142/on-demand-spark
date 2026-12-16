package app.didisnow.worker

/** Diagnostic provenance only: never changes dispatch or OTP authorization. */
object ObservationRules {
    /** API 24/25 safe: no java.time dependency or new desugaring requirement. */
    fun iso(at: Long = System.currentTimeMillis()): String = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply {
        timeZone = java.util.TimeZone.getTimeZone("UTC")
    }.format(java.util.Date(at))
    // Activate only after authenticated hosted native/network ingestion is verified.
    // Existing canonical booking ACKs remain active and unchanged.
    const val DIAGNOSTIC_BATCH_UPLOAD_ENABLED = false
    const val MAX_EVENTS = 50
    const val BATCH_SIZE = 12
    const val MAX_AGE_MS = 24L * 60 * 60 * 1000
    /** A sent batch is finished only when the receiver gives a final answer for every event in it. */
    fun batchSettled(sent: Int, accepted: Int, rejected: Int): Boolean =
        sent > 0 && accepted >= 0 && rejected >= 0 && accepted + rejected >= sent
    fun generation(value: String?): Int? = value?.toIntOrNull()?.takeIf { it > 0 }
    fun keep(now: Long, queuedAt: Long, attempts: Int): Boolean =
        queuedAt > 0 && now >= queuedAt && now - queuedAt < MAX_AGE_MS && attempts < 6
    fun watchdogDeadline(original: Long, tokenExpirySeconds: Long?): Long =
        original.takeIf { it > 0 } ?: tokenExpirySeconds ?: 0L
    fun identity(request: String?, booking: String?, generation: Int?, deadline: Long, event: String): String =
        "${request ?: booking ?: "unknown"}:${generation ?: "unknown"}:$deadline:$event"
}
