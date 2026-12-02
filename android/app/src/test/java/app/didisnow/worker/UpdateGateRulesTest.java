package app.didisnow.worker;

import static org.junit.Assert.*;
import org.junit.Test;

public class UpdateGateRulesTest {
  @Test public void olderBuildWithAvailableRequiredUpdateIsBlocked() {
    assertTrue(UpdateGateRules.requiresUpdate("worker", "android", "force", 104, 104, 105, 107, 107));
  }
  @Test public void requiredOrNewerBuildNeverBlocked() {
    assertFalse(UpdateGateRules.requiresUpdate("worker", "android", "force", 105, 105, 105, 107, 107));
    assertFalse(UpdateGateRules.requiresUpdate("worker", "android", "force", 108, 108, 105, 107, 107));
  }
  @Test public void offOrUnavailableOrMismatchedBuildNeverBlocks() {
    assertFalse(UpdateGateRules.requiresUpdate("worker", "android", "none", 104, 104, 105, 107, 107));
    assertFalse(UpdateGateRules.requiresUpdate("worker", "android", "force", 104, 104, 105, 107, 104));
    assertFalse(UpdateGateRules.requiresUpdate("worker", "android", "force", 104, 106, 105, 107, 107));
    assertFalse(UpdateGateRules.requiresUpdate("customer", "android", "force", 104, 104, 105, 107, 107));
  }
}