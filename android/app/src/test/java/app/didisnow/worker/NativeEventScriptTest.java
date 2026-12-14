package app.didisnow.worker;

import static org.junit.Assert.*;
import org.junit.Test;

public class NativeEventScriptTest {
    private static final String ID = "123e4567-e89b-12d3-a456-426614174000";

    @Test public void unknownScreenDispatchesNothing() {
        assertNull(NativeEventScript.navigate("home'});alert(1);//", ID, null));
        assertNull(NativeEventScript.navigate(null, ID, null));
    }
    @Test public void maliciousIdsAreDropped() {
        String js = NativeEventScript.navigate("bookings", "x'});alert(1);//", "</script>");
        assertNotNull(js);
        assertFalse(js.contains("alert"));
        assertTrue(js.contains("bookingId:\"\""));
        assertNull(NativeEventScript.cancelled("' + alert(1) + '"));
        assertNull(NativeEventScript.reassigned("1"));
    }
    @Test public void validValuesPassAsJsonStrings() {
        String js = NativeEventScript.navigate("payouts", ID, ID);
        assertTrue(js.contains("screen:\"payouts\""));
        assertTrue(js.contains("payoutId:\"" + ID + "\""));
        assertTrue(NativeEventScript.cancelled(ID).contains(ID));
    }
    @Test public void jsonStringEscapes() {
        assertEquals("\"a\\\"b\\\\c\\u2028\\u003c\"", NativeEventScript.jsonString("a\"b\\c\u2028<"));
    }
    @Test public void adminHistoryAliasWaitsForReactWithoutAcceptingArbitraryRoutes() {
        String js = NativeEventScript.navigate("payout_history", null, ID);
        assertTrue(js.contains("window.__pendingPayoutNavigation="));
        assertTrue(js.contains("screen:\"payouts\""));
        assertNull(NativeEventScript.navigate("/earnings/payouts", null, ID));
    }
}
