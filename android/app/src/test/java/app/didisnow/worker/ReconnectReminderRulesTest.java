package app.didisnow.worker;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;

public class ReconnectReminderRulesTest {
  static final String W = "11111111-2222-4333-8444-555555555555", R = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  static final long SENT = ReconnectReminderRules.date("2026-12-08T06:30:00Z");
  Map<String, String> msg() { Map<String, String> d = new HashMap<>(); d.put("type", "RECONNECT_REMINDER"); d.put("worker_id", W); d.put("reminder_id", R); d.put("sent_at", "2026-12-08T06:30:00Z"); d.put("expires_at", "2026-12-08T09:30:00Z"); return d; }

  @Test public void switchStaysOffUntilApproved() { assertFalse(ReconnectReminderRules.ENABLED); }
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
    assertEquals("बाद में याद दिलाएं", ReconnectReminderRules.text("hi")[3]);
    assertTrue(ReconnectReminderRules.text("te")[1].contains("Didi Now"));
  }
}
