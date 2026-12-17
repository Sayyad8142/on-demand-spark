package app.didisnow.worker;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class SmsRetrieverPluginTest {
  @Test public void extractsSixDigitLoginCode() {
    assertEquals("123456", SmsRetrieverPlugin.extractOtp("123456 is your Didi Now verification code. FA+9qCX9VSu"));
  }

  @Test public void usesFirstStandaloneSixDigitCode() {
    assertEquals("123456", SmsRetrieverPlugin.extractOtp("123456 then 654321"));
  }

  @Test public void rejectsPartialOrLongerNumbers() {
    assertNull(SmsRetrieverPlugin.extractOtp("12345 1234567"));
  }

  @Test public void ignoresMessagesWithoutACode() {
    assertNull(SmsRetrieverPlugin.extractOtp("No numeric login code"));
  }
}
