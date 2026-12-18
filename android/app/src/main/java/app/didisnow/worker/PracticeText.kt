package app.didisnow.worker

import android.content.Context

/** Display-only text for the isolated native practice alert. */
data class PracticeCopy(
    val title: String,
    val shortTitle: String,
    val practiceOnly: String,
    val service: String,
    val instant: String,
    val towerFlat: String,
    val notification: String,
    val accept: String,
    val reject: String,
)

object PracticeText {
    @JvmStatic fun forContext(ctx: Context): PracticeCopy {
        val language = ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            .getString("worker_language", "en")
        return when (language) {
            "hi" -> PracticeCopy(
                "टेस्ट बुकिंग — केवल अभ्यास", "टेस्ट बुकिंग", "केवल अभ्यास", "मेड सेवा",
                "तुरंत", "टावर 5 • फ्लैट", "₹100 • मेड सेवा • टावर 5, फ्लैट 1204", "स्वीकार करें", "मना करें",
            )
            "te" -> PracticeCopy(
                "టెస్ట్ బుకింగ్ — సాధన మాత్రమే", "టెస్ట్ బుకింగ్", "సాధన మాత్రమే", "మెయిడ్ సేవ",
                "తక్షణం", "టవర్ 5 • ఫ్లాట్", "₹100 • మెయిడ్ సేవ • టవర్ 5, ఫ్లాట్ 1204", "అంగీకరించండి", "తిరస్కరించండి",
            )
            else -> PracticeCopy(
                "TEST BOOKING — PRACTICE ONLY", "TEST BOOKING", "PRACTICE ONLY", "Maid Service",
                "Instant", "Tower 5 • Flat", "₹100 • Maid Service • Tower 5, Flat 1204", "ACCEPT", "REJECT",
            )
        }
    }
}
