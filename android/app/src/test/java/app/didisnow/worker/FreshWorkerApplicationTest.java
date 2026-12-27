package app.didisnow.worker;

import android.content.Context;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, application = android.app.Application.class)
public class FreshWorkerApplicationTest {
    @Test public void clearsOldBackgroundIdentityAndQueuesButKeepsLanguageAndFirebase() {
        Context c = RuntimeEnvironment.getApplication();
        c.getSharedPreferences("worker_prefs", 0).edit().putString("supabase_jwt", "old").commit();
        c.getSharedPreferences("booking_offer_queue", 0).edit().putString("accepted", "old").commit();
        c.getSharedPreferences("CapacitorStorage", 0).edit().putString("didi-worker-session", "old")
                .putString("worker_language", "te").commit();
        c.getSharedPreferences("com.google.firebase.messaging", 0).edit().putString("token", "current").commit();
        c.getSharedPreferences("CapWebViewSettings", 0).edit().putString("serverBasePath", "old-bundle").commit();
        FreshWorkerApplication.prepare(c);
        assertNull(c.getSharedPreferences("worker_prefs", 0).getString("supabase_jwt", null));
        assertTrue(c.getSharedPreferences("booking_offer_queue", 0).getAll().isEmpty());
        assertNull(c.getSharedPreferences("CapacitorStorage", 0).getString("didi-worker-session", null));
        assertEquals("te", c.getSharedPreferences("CapacitorStorage", 0).getString("worker_language", null));
        assertEquals("current", c.getSharedPreferences("com.google.firebase.messaging", 0).getString("token", null));
        assertNull(c.getSharedPreferences("CapWebViewSettings", 0).getString("serverBasePath", null));
    }
    @Test public void laterStartsPreserveNewLoginAndOffers() {
        Context c = RuntimeEnvironment.getApplication();
        FreshWorkerApplication.prepare(c);
        c.getSharedPreferences("worker_prefs", 0).edit().putString("supabase_jwt", "new").commit();
        c.getSharedPreferences("booking_offer_queue", 0).edit().putString("offer", "new").commit();
        FreshWorkerApplication.prepare(c);
        assertEquals("new", c.getSharedPreferences("worker_prefs", 0).getString("supabase_jwt", null));
        assertEquals("new", c.getSharedPreferences("booking_offer_queue", 0).getString("offer", null));
    }
}