package app.didisnow.worker;

import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;
import org.junit.Test;

public class BankRegisteredRulesTest {
  private Map<String, String> msg() {
    Map<String, String> m = new HashMap<>();
    m.put("type", "BANK_REGISTERED");
    m.put("notification_type", "BANK_REGISTERED");
    m.put("worker_id", "worker-1");
    m.put("show_overlay", "false");
    return m;
  }

  @Test public void englishHindiTelugu() {
    assertEquals("Bank account registered", BankRegisteredRules.title("en"));
    assertEquals("बैंक खाता पंजीकृत हुआ", BankRegisteredRules.title("hi"));
    assertEquals("బ్యాంకు ఖాతా నమోదైంది", BankRegisteredRules.title("te"));
    assertTrue(BankRegisteredRules.body("en").contains("registered with Cashfree"));
    assertTrue(BankRegisteredRules.body("hi").contains("Cashfree"));
    assertTrue(BankRegisteredRules.body("te").contains("Cashfree"));
  }

  @Test public void malformedOrOtherTypeDoesNotDisplay() {
    Map<String, String> m = msg();
    assertNotNull(BankRegisteredRules.dedupeKey(m));
    m.remove("worker_id");
    assertNull(BankRegisteredRules.dedupeKey(m));
    m.put("type", "BOOKING_ALERT");
    m.put("notification_type", "BOOKING_ALERT");
    assertFalse(BankRegisteredRules.isType(m));
  }

  @Test public void retriesDedupedButLaterRegistrationCanShow() {
    long first = 1_000_000L;
    assertTrue(BankRegisteredRules.shouldShow(0L, first));
    assertFalse(BankRegisteredRules.shouldShow(first, first + BankRegisteredRules.DEDUPE_WINDOW_MS - 1));
    assertTrue(BankRegisteredRules.shouldShow(first, first + BankRegisteredRules.DEDUPE_WINDOW_MS));
  }

  @Test public void correctedBankGetsItsOwnDedupeKey() {
    Map<String, String> first = msg();
    first.put("masked_bank_account", "••••1234");
    Map<String, String> corrected = msg();
    corrected.put("masked_bank_account", "••••5678");
    assertNotEquals(BankRegisteredRules.dedupeKey(first), BankRegisteredRules.dedupeKey(corrected));
  }
}
