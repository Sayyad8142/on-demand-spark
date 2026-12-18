package app.didisnow.worker;

import android.content.Context;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, manifest = Config.NONE)
public class PracticeTextTest {
    private Context ctx;
    @Before public void reset() {
        ctx = RuntimeEnvironment.getApplication();
        ctx.getSharedPreferences("CapacitorStorage", 0).edit().clear().commit();
    }
    @Test public void englishUsesExactFictionalBookingDetails() {
        PracticeCopy copy = PracticeText.forContext(ctx);
        assertEquals("TEST BOOKING — PRACTICE ONLY", copy.getTitle());
        assertEquals("Maid Service", copy.getService());
        assertTrue(copy.getNotification().contains("Tower 5, Flat 1204"));
    }
    @Test public void hindiAndTeluguAreDisplayOnly() {
        ctx.getSharedPreferences("CapacitorStorage", 0).edit().putString("worker_language", "hi").commit();
        assertEquals("मेड सेवा", PracticeText.forContext(ctx).getService());
        ctx.getSharedPreferences("CapacitorStorage", 0).edit().putString("worker_language", "te").commit();
        assertEquals("మెయిడ్ సేవ", PracticeText.forContext(ctx).getService());
    }
}
