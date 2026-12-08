package app.didisnow.worker;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;

public class ReconnectReminderRulesTest {
  static final String W = "11111111-2222-4333-8444-555555555555", R = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  static final long SENT = ReconnectReminderRules.date("2026-12-08T06:30:00Z");
  Map<String, String> msg() { Map<String, String> d = new HashMap<>(); d.put("type", "RECONNECT_REMINDER"); d.put("worker_id", W); d.put("reminder_id", R); d.put("sent_at", "2026-12-08T06:30:00Z"); d.put("expires_at", "2026-12-08T09:30:00Z"); return d; }

  @Test public void nativeCapabilityOnServerStaysAuthoritative() { assertTrue(ReconnectReminderRules.ENABLED); }
  static final ReconnectReminderRules.Outcome D = ReconnectReminderRules.Outcome.DISPLAY;
  static ReconnectReminderRules.Outcome d(boolean offer, boolean busy, boolean job, boolean start, boolean closing, long open, ReconnectReminderRules.Verdict v, boolean overlay, boolean notif, long yield, boolean same, long now) {
    return ReconnectReminderRules.decide(now, SENT + 3 * 3600_000L, SENT, same, yield, SENT + 1000, offer, busy, job, start, closing, open, v, overlay, notif);
  }
  static final ReconnectReminderRules.Verdict OK = ReconnectReminderRules.Verdict.ALLOW;
  @Test public void serverVerdictFailsClosed() {
    assertEquals(OK, ReconnectReminderRules.verdict(200, "{\"success\":true,\"suppress\":false}"));
    assertEquals(ReconnectReminderRules.Verdict.SUPPRESS, ReconnectReminderRules.verdict(200, "{\"success\": true, \"suppress\": true}"));
    assertEquals(ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(200, "{\"success\":false,\"suppress\":false}"));
    assertEquals("old backend without suppress", ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(200, "{\"success\":true}"));
    assertEquals(ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(404, "{}"));
    assertEquals("offline", ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(-1, ""));
    assertEquals(ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(200, "null"));
    assertEquals("duplicate key", ReconnectReminderRules.Verdict.UNVERIFIED, ReconnectReminderRules.verdict(200, "{\"success\":true,\"suppress\":false,\"suppress\":true}"));
  }
  @Test public void recentOpenDiscardsOlderReminder() {
    assertTrue(ReconnectReminderRules.outdatedByOpen(SENT, SENT + 1));
    assertTrue(ReconnectReminderRules.outdatedByOpen(SENT, SENT));
    assertFalse(ReconnectReminderRules.outdatedByOpen(SENT, SENT - 1));
    assertFalse(ReconnectReminderRules.outdatedByOpen(SENT, 0));
    assertEquals(ReconnectReminderRules.Outcome.SUPPRESS_RECENT_OPEN, d(false,false,false,false,false, SENT + 60_000, OK, true, true, 0, true, SENT + 120_000));
  }
  @Test public void displayOnlyWhenEverythingAgrees() {
    long now = SENT + 60_000;
    assertEquals(D, d(false,false,false,false,false, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SKIP_BOOKING_OFFER, d(true,false,false,false,false, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SKIP_BOOKING_OFFER, d(false,true,false,false,false, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SKIP_ACTIVE_JOB, d(false,false,true,false,false, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SKIP_START_OTP, d(false,false,false,true,false, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SKIP_CLOSING_OTP, d(false,false,false,false,true, 0, OK, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SUPPRESS_SERVER, d(false,false,false,false,false, 0, ReconnectReminderRules.Verdict.SUPPRESS, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SUPPRESS_UNVERIFIED, d(false,false,false,false,false, 0, ReconnectReminderRules.Verdict.UNVERIFIED, true, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.NOTIFICATIONS_DISABLED, d(false,false,false,false,false, 0, OK, false, false, 0, true, now));
    assertEquals("notification fallback", D, d(false,false,false,false,false, 0, OK, false, true, 0, true, now));
    assertEquals(ReconnectReminderRules.Outcome.SUPPRESS_ACCOUNT_CHANGED, d(false,false,false,false,false, 0, OK, true, true, 0, false, now));
    assertEquals(ReconnectReminderRules.Outcome.EXPIRED, d(false,false,false,false,false, 0, OK, true, true, 0, true, SENT + 3 * 3600_000L));
  }
  @Test public void delayedVerdictAfterBookingAlertNeverPresents() {
    assertEquals(ReconnectReminderRules.Outcome.SUPPRESS_BOOKING_STARTED, d(false,false,false,false,false, 0, OK, true, true, SENT + 5000, true, SENT + 60_000));
    assertEquals("older booking alert does not block", D, d(false,false,false,false,false, 0, OK, true, true, SENT, true, SENT + 60_000));
  }
  @Test public void onlySupportedLifecycleEventsAreReported() {
    for (ReconnectReminderRules.Outcome o : ReconnectReminderRules.Outcome.values()) {
      String e = ReconnectReminderRules.reportFor(o);
      if (e != null) assertTrue(o + "→" + e, ReconnectReminderRules.SUPPORTED_EVENTS.contains(e));
    }
    assertNull("skips are local-only until Admin adds events", ReconnectReminderRules.reportFor(ReconnectReminderRules.Outcome.SKIP_CLOSING_OTP));
    assertNull(ReconnectReminderRules.reportFor(ReconnectReminderRules.Outcome.SUPPRESS_RECENT_OPEN));
    assertEquals("failed", ReconnectReminderRules.reportFor(ReconnectReminderRules.Outcome.NOTIFICATIONS_DISABLED));
    assertEquals("expired", ReconnectReminderRules.reportFor(ReconnectReminderRules.Outcome.EXPIRED));
    assertFalse(ReconnectReminderRules.SUPPORTED_EVENTS.contains("overlay_skipped"));
  }
  @Test public void ownAccountOnly() {
    assertTrue(ReconnectReminderRules.valid(msg(), W, SENT));
    assertFalse(ReconnectReminderRules.valid(msg(), R, SENT));
    assertFalse(ReconnectReminderRules.valid(msg(), null, SENT));
  }
  @Test public void delayedAndExpiredRejected() {
    assertTrue(ReconnectReminderRules.valid(msg(), W, SENT + 3 * 3600_000L - 1));
    assertFalse(ReconnectReminderRules.valid(msg(), W, SENT + 3 * 3600_000L));
    Map<String, String> d = msg(); d.put("expires_at", "2026-12-09T06:30:00Z");
    assertFalse("6h hard cap", ReconnectReminderRules.valid(d, W, SENT + 6 * 3600_000L));
    assertFalse("far future", ReconnectReminderRules.valid(msg(), W, SENT - 10 * 60_000L));
  }
  @Test public void malformedRejected() {
    Map<String, String> d = msg(); d.put("reminder_id", "x"); assertFalse(ReconnectReminderRules.valid(d, W, SENT));
    d = msg(); d.remove("sent_at"); assertFalse(ReconnectReminderRules.valid(d, W, SENT));
    d = msg(); d.put("type", "BOOKING_ALERT"); assertFalse(ReconnectReminderRules.valid(d, W, SENT));
  }
  @Test public void bookingAndOtpWin() {
    assertTrue(ReconnectReminderRules.mayPresent(false, false, false));
    assertFalse(ReconnectReminderRules.mayPresent(true, false, false));
    assertFalse(ReconnectReminderRules.mayPresent(false, true, false));
    assertFalse(ReconnectReminderRules.mayPresent(false, false, true));
  }
  @Test public void permissionFallback() {
    assertEquals("overlay", ReconnectReminderRules.presenter(true, false));
    assertEquals("notification", ReconnectReminderRules.presenter(false, true));
    assertNull(ReconnectReminderRules.presenter(false, false));
  }
  @Test public void threeLanguages() {
    assertEquals("Stay Connected", ReconnectReminderRules.text("en")[0]);
    assertEquals("Open Didi Now App", ReconnectReminderRules.text("xx")[2]);
    assertEquals(3, ReconnectReminderRules.text("hi").length);
    assertTrue(ReconnectReminderRules.text("te")[1].contains("Didi Now"));
  }
}
