package app.didisnow.worker;
import org.junit.Test;
import static org.junit.Assert.*;
public class OperationalHeartbeatRulesTest {
    private final String worker = "22222222-2222-4222-8222-222222222222";
    @Test public void distinctWorkerIdentityIsPreserved() { assertEquals(worker, OperationalHeartbeatRules.workerId(1, "current", worker, "required", false)); }
    @Test public void archivedOrFreshApplicantNeverSendsHeartbeat() { for (String status : new String[]{"reauthentication_required", "fresh_registration_required", "unavailable"}) assertNull(OperationalHeartbeatRules.workerId(1, status, worker, "required", false)); }
    @Test public void malformedOrRestrictedIdentityNeverFallsBack() { assertNull(OperationalHeartbeatRules.workerId(1,"current","auth-id","required",false)); assertNull(OperationalHeartbeatRules.workerId(1,"current",worker,"required",true)); assertNull(OperationalHeartbeatRules.workerId(2,"current",worker,"required",false)); }
}
