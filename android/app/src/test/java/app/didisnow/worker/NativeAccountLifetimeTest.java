package app.didisnow.worker;
import org.junit.Test;
import static org.junit.Assert.*;

public class NativeAccountLifetimeTest {
  @Test public void heartbeatRequiresTheSameNonemptyOwnerAndEpoch() {
    long pending = NativeAccountLifetime.capture();
    assertTrue(NativeAccountLifetime.current(pending, "worker-a", "worker-a"));
    assertFalse(NativeAccountLifetime.current(pending, "worker-a", "worker-b"));
    assertFalse(NativeAccountLifetime.current(pending, null, null));
    assertFalse(NativeAccountLifetime.current(pending, "", ""));
    NativeAccountLifetime.invalidate();
    assertFalse(NativeAccountLifetime.current(pending, "worker-a", "worker-a"));
  }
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
