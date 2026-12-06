package app.didisnow.worker

import android.app.KeyguardManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationManagerCompat

/**
 * Booking-specific, incident-time diagnostics persisted through WorkerLog.
 * No tokens, customer details, exception bodies or network identifiers are accepted.
 * Every failure is swallowed: diagnostics must never block delivery or acceptance.
 */
object NotificationDiagnostics {
    private fun part(value: String?, fallback: String = "unknown"): String {
        val safe = value?.take(64)?.replace(Regex("[^A-Za-z0-9_.:-]"), "_") ?: return fallback
        return safe.ifBlank { fallback }
    }

    private fun network(ctx: Context): String = try {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val caps = cm?.activeNetwork?.let { cm.getNetworkCapabilities(it) }
        when {
            caps == null -> "none"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "other"
        }
    } catch (_: Throwable) { "unknown" }

    @JvmStatic
    fun httpCategory(code: Int): String = when (code) {
        in 200..299 -> "2xx"
        400 -> "400"
        401, 403 -> "auth"
        408 -> "408"
        429 -> "429"
        in 400..499 -> "4xx"
        in 500..599 -> "5xx"
        else -> "network"
    }

    @JvmStatic
    @JvmOverloads
    fun record(
        ctx: Context,
        stage: String,
        bookingId: String? = null,
        bookingRequestId: String? = null,
        outcome: String = "ok",
        httpCode: Int? = null,
    ) {
        try {
            val app = ctx.applicationContext
            val pi = app.packageManager.getPackageInfo(app.packageName, 0)
            val build = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
            val locked = try {
                (app.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager)?.isKeyguardLocked?.toString() ?: "unknown"
            } catch (_: Throwable) { "unknown" }
            val notifications = try { NotificationManagerCompat.from(app).areNotificationsEnabled().toString() } catch (_: Throwable) { "unknown" }
            val overlay = try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) "not_required" else android.provider.Settings.canDrawOverlays(app).toString()
            } catch (_: Throwable) { "unknown" }
            val battery = try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) "not_required"
                else (app.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isIgnoringBatteryOptimizations(app.packageName)?.let { if (it) "unrestricted" else "optimized" } ?: "unknown"
            } catch (_: Throwable) { "unknown" }
            val message = buildString {
                append("stage=").append(part(stage))
                append(" booking=").append(part(bookingId, "none"))
                append(" request=").append(part(bookingRequestId, "none"))
                append(" outcome=").append(part(outcome))
                append(" app=").append(part(pi.versionName)).append('(').append(build).append(')')
                append(" android=").append(part(Build.VERSION.RELEASE)).append('/').append(Build.VERSION.SDK_INT)
                append(" device=").append(part(Build.MANUFACTURER)).append('/').append(part(Build.MODEL))
                append(" state=").append(MainActivity.appStateForDiagnostics())
                append(" locked=").append(locked)
                append(" net=").append(network(app))
                append(" notification_permission=").append(notifications)
                append(" overlay_permission=").append(overlay)
                append(" battery=").append(battery)
                httpCode?.let { append(" http=").append(httpCategory(it)) }
            }
            WorkerLog.add(app, "BOOKING_DIAG", message)
        } catch (_: Throwable) {
            // Never affect booking receipt, display, ACK or acceptance.
        }
    }
}
