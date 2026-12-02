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
  @Test public void malformedDropped() { assertNull(PayoutSuccessRules.parse(msg("0", "instant"))); assertNull(PayoutSuccessRules.parse(msg("10", "manual"))); }
  @Test public void notOtherTypes() { Map<String, String> m = msg("10", "instant"); m.put("type", "BOOKING_ALERT"); assertFalse(PayoutSuccessRules.isType(m)); }
}
