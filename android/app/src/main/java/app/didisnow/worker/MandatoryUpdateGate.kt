package app.didisnow.worker

import android.content.Context
/** Compatibility shim for existing native callers. Booking RPCs alone authorize acceptance. */
object MandatoryUpdateGate {
    fun required(context: Context, baseUrl: String, anonKey: String): Boolean {
        // Update prompts are dismissible recommendations, never booking authorization.
        // No network or Play lookup may delay an incoming Accept.
        return false
    }

    fun message(context: Context): String = when (context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en")) {
        "hi" -> "ऐप अपडेट ज़रूरी है। नई बुकिंग स्वीकार करने से पहले ऐप अपडेट करें।"
        "te" -> "యాప్ నవీకరణ అవసరం. కొత్త బుకింగ్ అంగీకరించే ముందు యాప్‌ను నవీకరించండి."
        else -> "App Update Required. Update before accepting a new booking."
    }
}