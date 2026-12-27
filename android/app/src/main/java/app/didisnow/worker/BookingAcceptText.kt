package app.didisnow.worker

import android.content.Context

/** Presentation only; never used as an RPC input or acceptance decision. */
object BookingAcceptText {
    fun text(ctx: Context, key: String): String = copy(
        ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE).getString("worker_language", "en"), key)

    @JvmStatic fun copy(language: String?, key: String): String {
        val messages = when (language) {
            "hi" -> mapOf("accept" to "स्वीकार करें", "processing" to "बुकिंग स्वीकार की जा रही है…", "success" to "बुकिंग सफलतापूर्वक स्वीकार हो गई।", "network" to "कनेक्शन में समस्या है। बुकिंग की स्थिति जाँच रहे हैं…", "retry" to "बुकिंग की पुष्टि नहीं हो सकी। कृपया फिर कोशिश करें।", "expired" to "इस बुकिंग का समय समाप्त हो गया है।", "taken" to "दूसरी कर्मचारी ने यह बुकिंग स्वीकार कर ली है।", "cancelled" to "यह बुकिंग रद्द कर दी गई है।", "closed" to "यह ऑफ़र बंद हो गया है। नए ऑफ़र का इंतज़ार करें।", "session" to "कृपया ऐप खोलकर दोबारा लॉग इन करें।", "eligibility" to "आपका खाता अभी यह बुकिंग स्वीकार नहीं कर सकता। सहायता से संपर्क करें।", "busy" to "पहले अपनी चालू बुकिंग पूरी करें।", "offline" to "आप अभी ऑफ़लाइन हैं। उपलब्धता जाँचें।", "update" to "सर्वर को ऐप का नया संस्करण चाहिए। सहायता से संपर्क करें।")
            "te" -> mapOf("accept" to "అంగీకరించండి", "processing" to "బుకింగ్‌ను అంగీకరిస్తోంది…", "success" to "బుకింగ్ విజయవంతంగా అంగీకరించబడింది.", "network" to "కనెక్షన్ సమస్య. బుకింగ్ స్థితిని తనిఖీ చేస్తున్నాం…", "retry" to "బుకింగ్‌ను నిర్ధారించలేకపోయాం. దయచేసి మళ్లీ ప్రయత్నించండి.", "expired" to "ఈ బుకింగ్ ఆఫర్ గడువు ముగిసింది.", "taken" to "మరో వర్కర్ ఈ బుకింగ్‌ను అంగీకరించారు.", "cancelled" to "ఈ బుకింగ్ రద్దయింది.", "closed" to "ఈ ఆఫర్ ముగిసింది. కొత్త ఆఫర్ కోసం వేచి ఉండండి.", "session" to "దయచేసి యాప్ తెరిచి మళ్లీ లాగిన్ చేయండి.", "eligibility" to "మీ ఖాతా ప్రస్తుతం ఈ బుకింగ్‌ను అంగీకరించలేదు. సహాయాన్ని సంప్రదించండి.", "busy" to "ముందుగా మీ ప్రస్తుత బుకింగ్‌ను పూర్తి చేయండి.", "offline" to "మీరు ప్రస్తుతం ఆఫ్‌లైన్‌లో ఉన్నారు. అందుబాటును తనిఖీ చేయండి.", "update" to "సర్వర్‌కు కొత్త యాప్ వెర్షన్ అవసరం. సహాయాన్ని సంప్రదించండి.")
            else -> mapOf("accept" to "ACCEPT", "processing" to "Accepting booking…", "success" to "Booking accepted successfully.", "network" to "Connection issue. Checking booking status…", "retry" to "Couldn't confirm the booking. Please try again.", "expired" to "This booking offer has expired.", "taken" to "Another worker accepted this booking.", "cancelled" to "This booking was cancelled.", "closed" to "This offer is closed. Wait for a new offer.", "session" to "Please open the app and log in again.", "eligibility" to "Your account cannot accept this booking right now. Contact support.", "busy" to "Complete your current booking first.", "offline" to "You are currently offline. Check your availability.", "update" to "The server requires a newer app version. Contact support.")
        }
        return messages[key] ?: messages.getValue("retry")
    }
}