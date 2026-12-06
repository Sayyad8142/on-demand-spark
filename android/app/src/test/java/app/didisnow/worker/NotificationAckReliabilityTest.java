package app.didisnow.worker;

import android.content.Context;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, manifest = Config.NONE)
public class NotificationAckReliabilityTest {
    private Context ctx;

    @Before public void reset() {
        ctx = RuntimeEnvironment.getApplication();
        ctx.getSharedPreferences("worker_ack_queue", Context.MODE_PRIVATE).edit().clear().commit();
        WorkerLog.INSTANCE.clear(ctx);
    }

    private String token(long expSeconds) {
        String payload = Base64.encodeToString(("{\"exp\":" + expSeconds + "}").getBytes(StandardCharsets.UTF_8),
            Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
        return "v1." + payload + ".signature";
    }

    @Test public void reopenedOfferDeadlineHasIndependentDurableAck() {
        long now = System.currentTimeMillis() / 1000;
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "durable", token(now + 60), 0L);
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "durable", token(now + 120), 0L);
        assertEquals(2, AckQueue.INSTANCE.size(ctx));
        AckQueue.Entry first = AckQueue.INSTANCE.snapshot(ctx).get(0);
        AckQueue.INSTANCE.remove(ctx, first);
        assertEquals(1, AckQueue.INSTANCE.size(ctx));
        assertEquals(now + 120, AckQueue.INSTANCE.snapshot(ctx).get(0).getOfferDeadline());
    }

    @Test public void duplicateSameGenerationIsStoredOnce() {
        long now = System.currentTimeMillis() / 1000;
        String token = token(now + 60);
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "durable", token, 0L);
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "durable", token, 0L);
        assertEquals(1, AckQueue.INSTANCE.size(ctx));
    }

    @Test public void skippedResponseIsNeverDeliveryEvidence() {
        assertTrue(BackendSync.INSTANCE.skippedAckBody("{\"skipped\":true,\"reason\":\"request_not_found\"}"));
        assertFalse(BackendSync.INSTANCE.skippedAckBody("{\"ok\":true}"));
        assertFalse(BackendSync.INSTANCE.skippedAckBody("not-json"));
    }

    @Test public void diagnosticsUseSanitizedHttpCategoriesAndNoPrivatePayload() {
        assertEquals("auth", NotificationDiagnostics.httpCategory(401));
        assertEquals("429", NotificationDiagnostics.httpCategory(429));
        assertEquals("5xx", NotificationDiagnostics.httpCategory(503));
        NotificationDiagnostics.record(ctx, "popup_displayed", "booking", "request", "visible");
        String logs = WorkerLog.INSTANCE.read(ctx);
        assertTrue(logs.contains("popup_displayed"));
        assertFalse(logs.contains("ack_token"));
        assertFalse(logs.contains("customer"));
    }
}
