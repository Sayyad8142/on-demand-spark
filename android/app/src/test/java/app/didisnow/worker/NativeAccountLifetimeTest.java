package app.didisnow.worker;
import org.junit.Test;
import static org.junit.Assert.*;

public class NativeAccountLifetimeTest {
  @Test public void logoutOrAccountSwitchInvalidatesPendingRefreshEvenForSameReturningUser() {
    long pending = NativeAccountLifetime.capture();
    assertTrue(NativeAccountLifetime.current(pending));
    synchronized (NativeAccountLifetime.LOCK) { NativeAccountLifetime.invalidate(); }
    assertFalse(NativeAccountLifetime.current(pending));
    long fresh = NativeAccountLifetime.capture();
    assertTrue(NativeAccountLifetime.current(fresh));
    NativeAccountLifetime.invalidate();
    assertFalse(NativeAccountLifetime.current(fresh));
  }
}
