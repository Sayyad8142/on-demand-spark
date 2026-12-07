package app.didisnow.worker;

import org.junit.Test;
import static org.junit.Assert.*;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

public class PayoutEventRulesTest {
  static final String W="11111111-2222-4333-8444-555555555555", P="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  static final long NOW=Instant.parse("2026-12-07T14:00:00Z").toEpochMilli();
  Map<String,String> ev(String type) { Map<String,String> d=new HashMap<>(); d.put("type",type); d.put("worker_id",W); d.put("payout_id",P); d.put("attempt_no","1"); d.put("event_at","2026-12-07T14:00:00Z"); return d; }
  @Test public void everyEventIsNonBookingAndHasAnIdentity() {
    for(String t:new String[]{"PAYOUT_INITIATED","PAYOUT_PROCESSING","PAYOUT_RETRY_SCHEDULED","PAYOUT_RECOVERED","BANK_REGISTRATION_REQUIRED","PAYOUT_SUCCESS","DAILY_SUCCESS","DAILY_SCHEDULED","PAYOUT_FAILED","BANK_REGISTERED"}) assertNotNull(PayoutEventRules.dedupeKey(ev(t)));
    assertNull(PayoutEventRules.type(ev("BOOKING_ALERT")));
  }
  @Test public void ownWorkerOnly() { assertTrue(PayoutEventRules.forWorker(ev("PAYOUT_SUCCESS"),W)); assertFalse(PayoutEventRules.forWorker(ev("PAYOUT_SUCCESS"),P)); assertFalse(PayoutEventRules.forWorker(ev("PAYOUT_SUCCESS"),null)); }
  @Test public void finiteExpiryAndProviderConfirmation() {
    Map<String,String> d=ev("PAYOUT_PROCESSING"); assertTrue(PayoutEventRules.current(d,NOW+299999)); assertFalse(PayoutEventRules.current(d,NOW+300000));
    d=ev("PAYOUT_SUCCESS"); d.put("payout_status","processing"); assertFalse(PayoutEventRules.current(d,NOW)); d.put("payout_status","paid"); assertTrue(PayoutEventRules.current(d,NOW)); assertFalse(PayoutEventRules.current(d,NOW+86400000));
  }
  @Test public void dailyWithoutPayoutExpiresAtEightIst() { Map<String,String> d=ev("DAILY_SCHEDULED"); d.remove("payout_id"); d.put("batch_date_ist","2026-12-07"); assertNotNull(PayoutEventRules.dedupeKey(d)); assertTrue(PayoutEventRules.current(d,NOW)); assertFalse(PayoutEventRules.current(d,NOW+1800000)); }
  @Test public void scheduledRetryExpiresAtBackendTime() { Map<String,String> d=ev("PAYOUT_RETRY_SCHEDULED"); d.put("next_retry_at","2026-12-07T14:01:00Z"); assertFalse(PayoutEventRules.current(d,NOW+60000)); }
  @Test public void olderAttemptAndStateCannotRegress() { Map<String,String> d=ev("PAYOUT_PROCESSING"); assertFalse(PayoutEventRules.newer(d,2,NOW,4)); d.put("attempt_no","3"); assertTrue(PayoutEventRules.newer(d,2,NOW,4)); d.put("attempt_no","2"); assertFalse(PayoutEventRules.newer(d,2,NOW,4)); }
  @Test public void oneSuccessCategoryAndNormalizedAttempt() { assertEquals(PayoutEventRules.dedupeKey(ev("PAYOUT_SUCCESS")),PayoutEventRules.dedupeKey(ev("PAYOUT_RECOVERED"))); Map<String,String> d=ev("PAYOUT_FAILED"); d.put("attempt_no","01"); assertEquals(PayoutEventRules.dedupeKey(ev("PAYOUT_FAILED")),PayoutEventRules.dedupeKey(d)); }
  @Test public void invalidAndFutureDatesRefused() { Map<String,String> d=ev("PAYOUT_SUCCESS"); d.put("event_at","bad"); assertFalse(PayoutEventRules.current(d,NOW)); d.put("event_at","2026-12-08T14:00:00Z"); assertFalse(PayoutEventRules.current(d,NOW)); }
}