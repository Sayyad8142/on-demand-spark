package app.didisnow.worker;

import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;
import org.junit.Test;

public class PayoutSuccessRulesTest {
  private Map<String, String> msg(String amount, String type) {
    Map<String, String> m = new HashMap<>();
    m.put("type", "PAYOUT_SUCCESS"); m.put("payout_id", "3f2a1c4e-1b2d-4c3e-9a8b-7c6d5e4f3a2b");
    m.put("amount_inr", amount); m.put("payout_type", type); m.put("currency", "INR");
    return m;
  }
  @Test public void instantText() { assertEquals("₹200 received successfully in your bank account.", PayoutSuccessRules.body(PayoutSuccessRules.parse(msg("200", "instant")), "en")); }
  @Test public void dailyText() { assertEquals("Your daily earnings of ₹1,010 have been paid successfully.", PayoutSuccessRules.body(PayoutSuccessRules.parse(msg("1010", "daily_batch")), "en")); }
  @Test public void deployedDailyWithoutCurrency() {
    Map<String, String> m = msg("1010", "daily"); m.remove("currency");
    PayoutSuccessRules.Payout p = PayoutSuccessRules.parse(m);
    assertNotNull(p); assertTrue(p.daily);
    assertEquals("Your daily earnings of ₹1,010 have been paid successfully.", PayoutSuccessRules.body(p, "en"));
  }
  @Test public void indianAmountsMatchJavascript() {
    assertEquals("1,00,000", PayoutSuccessRules.parse(msg("100000", "instant")).amount);
    assertEquals("12,34,567.50", PayoutSuccessRules.parse(msg("1234567.5", "daily")).amount);
  }
  @Test public void currencyCompatibility() {
    Map<String, String> m = msg("200", "instant"); m.put("currency", "inr"); assertNotNull(PayoutSuccessRules.parse(m));
    m.put("currency", "USD"); assertNull(PayoutSuccessRules.parse(m));
  }
  @Test public void malformedDropped() { assertNull(PayoutSuccessRules.parse(msg("0", "instant"))); assertNull(PayoutSuccessRules.parse(msg("10", "manual"))); }
  @Test public void notOtherTypes() { Map<String, String> m = msg("10", "instant"); m.put("type", "BOOKING_ALERT"); assertFalse(PayoutSuccessRules.isType(m)); }
  @Test public void notificationTypeAlias() { Map<String, String> m = msg("10", "instant"); m.remove("type"); m.put("notification_type", "PAYOUT_SUCCESS"); assertTrue(PayoutSuccessRules.isType(m)); }
}
