package app.didisnow.worker

import org.junit.Assert.*
import org.junit.Test

class PassbookOcrRulesTest {
    @Test fun keepsLabelAndAccountAcrossWidePrintedGap() {
        assertEquals(listOf("Account No: 00123456789"), PassbookOcrRules.splitWideGaps(listOf(
            PassbookOcrRules.Word("Account", 0, 80), PassbookOcrRules.Word("No:", 85, 110),
            PassbookOcrRules.Word("00123456789", 300, 490)), 20))
    }
    @Test fun keepsNameAcrossGapButSeparatesPatternNoise() {
        assertEquals(listOf("AN", "Name: ASHA RAO"), PassbookOcrRules.splitWideGaps(listOf(
            PassbookOcrRules.Word("AN", 0, 20), PassbookOcrRules.Word("Name:", 150, 210),
            PassbookOcrRules.Word("ASHA", 400, 450), PassbookOcrRules.Word("RAO", 460, 500)), 20))
    }
    @Test fun labelsOutrankLongCoverTextForOrientation() {
        assertTrue(PassbookOcrRules.readableScore("Name: ASHA RAO\nAccount No: 00123456789\nIFSC: SBIN0004321") >
            PassbookOcrRules.readableScore("Safety advice ".repeat(80)))
    }
    @Test fun handlesAllQuarterTurnsAndBoundedScale() {
        assertEquals(listOf(0, 90, 270, 180), PassbookOcrRules.turnsToTry(800, 600))
        assertEquals(2f, PassbookOcrRules.targetScale(800, 600))
        assertEquals(.5f, PassbookOcrRules.targetScale(4800, 3600))
    }
}