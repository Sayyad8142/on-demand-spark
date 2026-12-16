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

    @Test public void delayedQueuePreservesOriginalTimeAndGeneration() {
        long now = System.currentTimeMillis() / 1000;
        String observation = "2026-12-16T10:00:00.000Z";
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "popup_shown", "old-version", "background", token(now + 60), 0L, observation, 2, "background");
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "popup_shown", "new-version", "foreground", token(now + 60), 0L, "2026-12-16T10:01:00.000Z", 2, "foreground");
        AckQueue.Entry entry = AckQueue.INSTANCE.snapshot(ctx).get(0);
        assertEquals(1, AckQueue.INSTANCE.size(ctx));
        assertEquals(observation, entry.getClientEventAt());
        assertEquals(Integer.valueOf(2), entry.getOfferGeneration());
        assertEquals("background", entry.getObservedAppState());
        assertEquals(now + 60, entry.getOfferDeadline());
    }

    @Test public void sameDeadlineDifferentNumericGenerationIsIndependent() {
        long now = System.currentTimeMillis() / 1000;
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "foreground", token(now + 60), 0L, "2026-12-16T10:00:00.000Z", 1, "foreground");
        AckQueue.INSTANCE.enqueue(ctx, "booking", "request", "push_received", "test", "foreground", token(now + 60), 0L, "2026-12-16T10:00:00.000Z", 2, "foreground");
        assertEquals(2, AckQueue.INSTANCE.size(ctx));
        AckQueue.INSTANCE.remove(ctx, AckQueue.INSTANCE.snapshot(ctx).get(0));
        assertEquals(Integer.valueOf(2), AckQueue.INSTANCE.snapshot(ctx).get(0).getOfferGeneration());
    }

    @Test public void pendingAuthDuplicateKeepsOriginalObservation() {
        AckQueue.INSTANCE.clear(ctx);
        org.json.JSONObject first = new org.json.JSONObject();
        org.json.JSONObject later = new org.json.JSONObject();
        try { first.put("client_event_at", "original"); later.put("client_event_at", "later"); } catch (Exception e) { throw new AssertionError(e); }
        PendingAuthCalls.INSTANCE.enqueue(ctx, "endpoint", first, "own-request:g2");
        PendingAuthCalls.INSTANCE.enqueue(ctx, "endpoint", later, "own-request:g2");
        String stored = ctx.getSharedPreferences("pending_auth_calls", Context.MODE_PRIVATE).getString("queue", "[]");
        assertTrue(stored.contains("original"));
        assertFalse(stored.contains("later"));
        AckQueue.INSTANCE.clear(ctx);
        assertEquals("[]", ctx.getSharedPreferences("pending_auth_calls", Context.MODE_PRIVATE).getString("queue", "[]"));
    }

    @Test public void olderPopupNeverInheritsNewerRegistryGeneration() {
        NotificationDiagnostics.rememberOffer(ctx, "request", "2");
        NotificationDiagnostics.record(ctx, "popup_displayed", "booking", "request", "visible", null, 1);
        org.json.JSONArray old = NotificationDiagnostics.batch(ctx, "request", 1);
        assertEquals(1, old.length());
        assertEquals(0, NotificationDiagnostics.batch(ctx, "request", 2).length());
    }

    @Test public void skippedResponseIsNeverDeliveryEvidence() {
        assertTrue(BackendSync.INSTANCE.skippedAckBody("{\"skipped\":true,\"reason\":\"request_not_found\"}"));
        assertFalse(BackendSync.INSTANCE.skippedAckBody("{\"ok\":true}"));
        assertTrue(BackendSync.INSTANCE.skippedAckBody("{\"ok\":false}"));
        assertTrue(BackendSync.INSTANCE.skippedAckBody("{\"stale_generation\":true,\"applied\":false}"));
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
