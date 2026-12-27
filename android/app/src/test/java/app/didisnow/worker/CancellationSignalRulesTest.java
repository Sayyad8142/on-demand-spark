package app.didisnow.worker;

import static org.junit.Assert.*;
import org.junit.Test;
import java.nio.file.*;

public class CancellationSignalRulesTest {
  @Test public void onlyOwnConfirmedCancellationCanInterruptWork() {
    assertTrue(CancellationSignalRules.isConfirmed("cancelled", "own", "own"));
    for (String status : new String[]{"accepted", "started", "completed", null}) assertFalse(CancellationSignalRules.isConfirmed(status, "own", "own"));
    assertFalse(CancellationSignalRules.isConfirmed("cancelled", "other", "own"));
    assertFalse(CancellationSignalRules.isConfirmed("cancelled", null, "own"));
    assertFalse(CancellationSignalRules.isConfirmed("cancelled", "", ""));
  }
  @Test public void voiceStopsAfterExactlyThreeCompletedUtterances() {
    int completed = 0;
    while (CancellationSignalRules.shouldSpeak(completed)) completed++;
    assertEquals(3, completed);
    assertFalse(CancellationSignalRules.shouldSpeak(-1));
    assertFalse(CancellationSignalRules.shouldSpeak(4));
  }
  @Test public void pendingSignalSurvivesKilledAppButExpires() {
    long t = 1_000_000_000L;
    assertTrue(CancellationSignalRules.isPendingSignalFresh(t, t + 10 * 60_000L));
    assertFalse(CancellationSignalRules.isPendingSignalFresh(t, t + CancellationSignalRules.PENDING_SIGNAL_TTL_MS + 1));
    assertFalse(CancellationSignalRules.isPendingSignalFresh(0L, t));
    assertFalse(CancellationSignalRules.isPendingSignalFresh(t, t - 1));
  }
  @Test public void noticeNeverClaimsCancellation() {
    String text = (CancellationSignalRules.NOTICE_TITLE + " " + CancellationSignalRules.NOTICE_TEXT).toLowerCase();
    assertFalse(text.contains("cancel"));
  }
  @Test public void pushHandlerDoesNotReleaseWorkOrStopOtpAlarms() throws Exception {
    String src = new String(Files.readAllBytes(Paths.get("src/main/java/app/didisnow/worker/MyFirebaseService.java")));
    int start = src.indexOf("\"BOOKING_CANCELLED\".equals(type)");
    String branch = src.substring(start, src.indexOf("return;", start));
    assertFalse(branch.contains("releaseEndedBooking"));
    assertFalse(branch.contains("StartOtpAlarmEngine"));
    assertFalse(branch.contains("launchCancellationActivity"));
    assertTrue(branch.contains("NativeEventScript.safeId"));
  }
  @Test public void reassignPushDoesNotReleaseWorkOrStopOtpAlarms() throws Exception {
    String src = new String(Files.readAllBytes(Paths.get("src/main/java/app/didisnow/worker/MyFirebaseService.java")));
    int start = src.indexOf("\"BOOKING_REASSIGNED\".equals(type)");
    String branch = src.substring(start, src.indexOf("\n        return;\n      }", start));
    assertFalse(branch.contains("releaseEndedBooking("));
    assertFalse(branch.contains("StartOtpAlarmEngine"));
    assertTrue(branch.contains("NativeEventScript.safeId"));
  }
  @Test public void noticeIsTranslatedAndNeutral() {
    for (String lang : new String[]{"en", "hi", "te", null, "xx"}) {
      String t = CancellationSignalRules.noticeTitle(lang), b = CancellationSignalRules.noticeText(lang);
      assertFalse(t.isEmpty() || b.isEmpty());
      assertFalse((t + b).toLowerCase().contains("cancel"));
    }
    assertNotEquals(CancellationSignalRules.NOTICE_TITLE, CancellationSignalRules.noticeTitle("hi"));
    assertNotEquals(CancellationSignalRules.NOTICE_TITLE, CancellationSignalRules.noticeTitle("te"));
  }
}
