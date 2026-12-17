package app.didisnow.worker

/** Pure, Android-free OCR layout rules (checked by scripts/check-passbook-rules.sh). */
object PassbookOcrRules {
    data class Word(val text: String, val left: Int, val right: Int)

    /** Joins one recognised line, starting a new line at wide gaps so pattern noise never merges with a name. */
    fun splitWideGaps(words: List<Word>, lineHeight: Int): List<String> {
        val out = ArrayList<String>()
        val current = StringBuilder()
        var lastRight = Int.MIN_VALUE
        val gap = maxOf((lineHeight * 1.6).toInt(), 12)
        for (word in words.sortedBy { it.left }) {
            val text = word.text.trim()
            if (text.isEmpty()) continue
            // A printed label and its value often have a wide blank column between them.
            // Keep that pair together; still split unrelated pattern noise and later columns.
            val awaitingValue = Regex("(?i)^(?:name|customer\\s+name|account\\s+holder(?:\\s+name)?|a\\s*/\\s*c|account\\s*(?:no\\.?|number)|ccount\\s*no\\.?|ifsc(?:\\s+code)?|branch(?:\\s+name)?)\\s*[:：]\\s*$")
                .matches(current.toString().trim())
            if (current.isNotEmpty() && word.left - lastRight > gap && !awaitingValue) { out.add(current.toString()); current.setLength(0) }
            if (current.isNotEmpty()) current.append(' ')
            current.append(text)
            lastRight = word.right
        }
        if (current.isNotEmpty()) out.add(current.toString())
        return out
    }

    /** Orientation score: readable letters and digits; a sideways photo reads far fewer. */
    fun readableScore(text: String): Int = text.count { it.isLetterOrDigit() } +
        Regex("(?im)(?:^|\\n)\\s*(?:name|account\\s*(?:no\\.?|number)|ccount\\s*no\\.?|ifsc|branch)\\s*[:：]").findAll(text).count() * 1000

    /** Labels establish orientation only, never accuracy or permission to submit. */
    fun hasAccountSection(text: String): Boolean =
        Regex("(?im)^\\s*(?:name|customer\\s+name|account\\s+holder)\\s*[:：]").containsMatchIn(text) &&
        Regex("(?i)\\b(?:account|a\\s*/\\s*c)\\s*(?:no\\.?|number)\\s*[:：]").containsMatchIn(text) &&
        Regex("(?i)\\bIFSC\\s*(?:code)?\\s*[:：]").containsMatchIn(text)

    /** Gallery documents can be sideways or upside down in either aspect ratio. */
    fun turnsToTry(width: Int, height: Int): List<Int> = listOf(0, 90, 270, 180)

    /** Long side kept between 1400 and 2400 px: enlarge small photos (max 2x), reduce large ones. */
    fun targetScale(width: Int, height: Int): Float {
        val long = maxOf(width, height).toFloat()
        if (long <= 0f) return 1f
        return if (long < 1400f) minOf(2f, 2000f / long) else minOf(1f, 2400f / long)
    }
}
