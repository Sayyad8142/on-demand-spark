package app.didisnow.worker;

import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

/** Runs the production persisted queue, never sends a push or accepts a real booking. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28, manifest = Config.NONE)
public class RepeatBookingQueueTest {
    @Test public void reopeningWithDuplicateCannotExtendPersistedDeadline() {
        JSONObject first = offer("same", "r", 17);
        assertTrue(queue.enqueue(ctx, first));
        long original = first.optLong("expires_at");
        Intent duplicate = new Intent().putExtra("booking_id", "same")
            .putExtra("booking_request_id", "r").putExtra("expires_at", original + 60);
        queue.preserveLiveIntent(ctx, duplicate);
        // A later server deadline is an authorized retry and is kept as sent; it is never invented locally.
        assertEquals(original + 60, duplicate.getLongExtra("expires_at", 0L));
        Intent undatedTap = new Intent().putExtra("booking_id", "same");
        queue.preserveLiveIntent(ctx, undatedTap);
        assertEquals(original, undatedTap.getLongExtra("expires_at", 0L));
    }
    @Test public void undatedPushNeverUsesQueueArrivalAsExpiry() {
        JSONObject undated = queue.offerFromIntent(new Intent().putExtra("booking_id", "missing")
            .putExtra("sent_at", System.currentTimeMillis() / 1000).putExtra("ttl_seconds", 60));
        assertTrue(queue.isExpired(undated));
        assertFalse(queue.enqueue(ctx, undated));
    }
    @Test public void delayedAndDuplicateOffersNeverBecomeActionableNotifications() {
        for (int n = 0; n < 120; n++) {
            long deadline = System.currentTimeMillis() / 1000 - (n % 2 == 0 ? 1 : 28 * 60);
            Intent stale = new Intent().putExtra("booking_id", "late-" + n)
                .putExtra("booking_request_id", "request-" + n).putExtra("expires_at", deadline);
            assertFalse(queue.enqueue(ctx, queue.offerFromIntent(stale)));
            assertFalse(BookingNotifications.post(ctx, "late-" + n, stale));
            assertEquals(0, OfferTimer.INSTANCE.remainingSecondsFrom(stale));
        }
        assertNull(queue.nextValid(ctx));
        Intent unknown = new Intent().putExtra("booking_id", "unknown");
        assertFalse(BookingNotifications.post(ctx, "unknown", unknown));
    }
    @Test public void closureRemovesOnlyOriginalGenerationAndAllowsLaterOffer() {
        JSONObject first = offer("same", "r", 60);
        long deadline = first.optLong("expires_at");
        assertTrue(queue.enqueue(ctx, first));
        queue.retireGeneration(ctx, "same", deadline);
        assertFalse(queue.contains(ctx, "same"));
        assertTrue(queue.enqueue(ctx, offer("same", "r", 120)));
        queue.retireGeneration(ctx, "same", deadline);
        assertTrue(queue.contains(ctx, "same"));
        assertFalse(queue.enqueue(ctx, first));
    }
    @Test public void oneDeviceClaimAcrossDifferentBookings() {
        assertTrue(queue.beginAcceptance(ctx, "first"));
        assertFalse(queue.beginAcceptance(ctx, "second"));
        queue.endAcceptance(ctx, "second");
        assertFalse(queue.beginAcceptance(ctx, "second"));
        queue.endAcceptance(ctx, "first");
        assertTrue(queue.beginAcceptance(ctx, "second"));
    }
    @Test public void sameRowNewDeadlineIsNotRetiredDuplicate() {
        JSONObject first = offer("same", "same-row", 60);
        assertTrue(queue.enqueue(ctx, first));
        queue.remove(ctx, "same", "same-row");
        assertTrue(queue.enqueue(ctx, offer("same", "same-row", 120)));
        assertFalse(queue.enqueue(ctx, first));
    }
    @Test public void expiredRememberedRowDoesNotBlockNewGeneration() throws Exception {
        JSONObject old = offer("same", "same-row", 60);
        assertTrue(queue.enqueue(ctx, old));
        old.put("expires_at", System.currentTimeMillis() / 1000 - 1);
        ctx.getSharedPreferences("booking_offer_queue", Context.MODE_PRIVATE).edit()
            .putString("queue_v1", new org.json.JSONArray().put(old).toString()).commit();
        assertTrue(queue.enqueue(ctx, offer("same", "same-row", 60)));
    }
    private Context ctx;
    private final OfferQueue queue = OfferQueue.INSTANCE;

    @Before public void reset() {
        ctx = RuntimeEnvironment.getApplication();
        ctx.getSharedPreferences("booking_offer_queue", Context.MODE_PRIVATE).edit().clear().commit();
    }

    private JSONObject offer(String booking, String request, long seconds) {
        Intent intent = new Intent().putExtra("booking_id", booking)
            .putExtra("booking_request_id", request)
            .putExtra("expires_at", System.currentTimeMillis() / 1000 + seconds);
        return queue.offerFromIntent(intent);
    }

    @Test public void acceptCancelThenSecondOfferIsNotBusyOrDuplicate() {
        JSONObject first = offer("first", "request-1", 60);
        assertTrue(queue.enqueue(ctx, first));
        queue.setActive(ctx, first);
        queue.markAcceptedByMe(ctx, "first");
        queue.markLocallyBusy(ctx);
        queue.clearAll(ctx, "worker_accepted");
        assertTrue(queue.isLocallyBusy(ctx));
        queue.releaseEndedBooking(ctx, "first");
        assertFalse(queue.isLocallyBusy(ctx));
        assertFalse(queue.isAcceptedByMe(ctx, "first"));
        JSONObject second = offer("e11e9242", "request-2", 60);
        assertTrue(queue.enqueue(ctx, second));
        assertEquals("e11e9242", queue.bookingIdOf(queue.nextValid(ctx)));
    }

    private void retireFirstThenSecond(String reason) {
        JSONObject first = offer("first", "request-1", 60);
        JSONObject second = offer("second", "request-2", 60);
        assertTrue(queue.enqueue(ctx, first));
        queue.setActive(ctx, first);
        assertTrue(queue.enqueue(ctx, second));
        queue.remove(ctx, "first", "request-1");
        queue.setActive(ctx, null);
        assertFalse(reason, queue.isLocallyBusy(ctx));
        assertEquals("second", queue.bookingIdOf(queue.nextValid(ctx)));
    }

    @Test public void rejectThenSecondOffer() { retireFirstThenSecond("reject"); }
    @Test public void timeoutThenSecondOffer() { retireFirstThenSecond("timeout"); }
    @Test public void dismissedThenSecondOffer() { retireFirstThenSecond("dismissed"); }

    @Test public void duplicateSameOfferIsNotQueuedTwice() {
        assertTrue(queue.enqueue(ctx, offer("first", "request-1", 60)));
        assertFalse(queue.enqueue(ctx, offer("first", "request-1", 60)));
    }

    @Test public void expiredOfferIsNeverActionable() {
        assertTrue(queue.isExpired(offer("expired", "request-expired", -1)));
        assertFalse(queue.isExpired(offer("valid", "request-valid", 60)));
    }

    @Test public void oldCancellationDoesNotReleaseSecondAcceptedBooking() {
        queue.markAcceptedByMe(ctx, "second");
        queue.markLocallyBusy(ctx);
        queue.releaseEndedBooking(ctx, "first");
        assertTrue(queue.isLocallyBusy(ctx));
        assertTrue(queue.isAcceptedByMe(ctx, "second"));
    }

    @Test public void cancellationDoesNotDeleteSecondVisibleOffer() {
        JSONObject second = offer("second", "request-2", 60);
        queue.enqueue(ctx, second);
        queue.setActive(ctx, second);
        queue.releaseEndedBooking(ctx, "first");
        assertTrue(queue.contains(ctx, "second"));
        assertEquals(queue.keyOf(second), ctx.getSharedPreferences("booking_offer_queue", Context.MODE_PRIVATE).getString("active_key", null));
    }

    @Test public void cancellationReleasesOnlyMatchingAcceptanceClaim() {
        assertTrue(queue.beginAcceptance(ctx, "second"));
        queue.releaseEndedBooking(ctx, "first");
        assertTrue(queue.isAcceptInFlight(ctx, "second"));
        queue.releaseEndedBooking(ctx, "second");
        assertFalse(queue.isAcceptInFlight(ctx, "second"));
    }

    @Test public void retiredDuplicateCannotReopenAfterDismissal() {
        JSONObject first = offer("first", "request-1", 60);
        assertTrue(queue.enqueue(ctx, first));
        queue.remove(ctx, "first", "request-1");
        assertTrue(queue.isRetired(ctx, first));
        assertFalse(queue.enqueue(ctx, first));
    }

    @Test public void differentServerOfferIdentityRemainsIndependent() {
        queue.enqueue(ctx, offer("first", "request-1", 60));
        queue.remove(ctx, "first", "request-1");
        assertTrue(queue.enqueue(ctx, offer("first", "request-2", 60)));
    }

    @Test public void expiredArrivalCannotEnterQueue() {
        assertFalse(queue.enqueue(ctx, offer("expired", "request-expired", -1)));
        assertFalse(queue.contains(ctx, "expired"));
    }
    @Test public void completedAcceptedBookingReleasesLockForNextOffer() {
        JSONObject first = offer("done", "request-1", 60);
        assertTrue(queue.enqueue(ctx, first));
        queue.setActive(ctx, first);
        queue.remove(ctx, "done", "request-1");
        queue.markAcceptedByMe(ctx, "done");
        queue.markLocallyBusy(ctx);
        queue.clearAll(ctx, "worker_accepted");
        // Server-read completion (OverlayPlugin.releaseEndedBooking) arrives within the 10-minute window.
        queue.releaseEndedBooking(ctx, "done");
        assertFalse(queue.isLocallyBusy(ctx));
        assertTrue(queue.enqueue(ctx, offer("next", "request-2", 60)));
        assertEquals("next", queue.bookingIdOf(queue.nextValid(ctx)));
        // The already-handled offer stays blocked as a duplicate.
        assertFalse(queue.enqueue(ctx, first));
    }

    @Test public void threeConsecutiveOffersEachOpenAfterTheLastEnds() {
        for (int i = 1; i <= 3; i++) {
            String id = "b" + i;
            JSONObject o = offer(id, "r" + i, 60);
            assertTrue(id, queue.enqueue(ctx, o));
            assertEquals(id, queue.bookingIdOf(queue.nextValid(ctx)));
            queue.setActive(ctx, o);
            queue.remove(ctx, id, "r" + i);
            queue.markAcceptedByMe(ctx, id);
            queue.markLocallyBusy(ctx);
            assertFalse(id, queue.enqueue(ctx, o));
            queue.releaseEndedBooking(ctx, id);
            assertFalse(id, queue.isLocallyBusy(ctx));
        }
    }

    @Test public void repeatedReleaseIsHarmlessAndNeverTouchesOtherBookings() {
        queue.markAcceptedByMe(ctx, "mine");
        queue.markLocallyBusy(ctx);
        queue.releaseEndedBooking(ctx, "mine");
        queue.releaseEndedBooking(ctx, "mine");
        queue.releaseEndedBooking(ctx, "");
        queue.releaseEndedBooking(ctx, null);
        assertFalse(queue.isLocallyBusy(ctx));
        JSONObject other = offer("other", "request-o", 60);
        assertTrue(queue.enqueue(ctx, other));
        queue.releaseEndedBooking(ctx, "mine");
        assertTrue(queue.contains(ctx, "other"));
    }

    @Test public void retryIntentKeepsNewerDeadlineAndSuppressesDuplicateEffects() {
        JSONObject first = offer("same", "r", 60);
        queue.enqueue(ctx, first);
        long retryDeadline = first.optLong("expires_at") + 60;
        Intent retry = new Intent().putExtra("booking_id", "same").putExtra("booking_request_id", "r")
            .putExtra("expires_at", retryDeadline).putExtra("suppress_alert_sound", true);
        queue.preserveLiveIntent(ctx, retry);
        assertEquals(retryDeadline, retry.getLongExtra("expires_at", 0L));
        assertTrue(retry.getBooleanExtra("suppress_alert_sound", false));
    }

    @Test public void liveSameRequestRetryUsesLaterServerDeadlineOnly() {
        JSONObject first = offer("same", "same-request", 60);
        JSONObject retry = offer("same", "same-request", 120);
        assertEquals(OfferQueue.EnqueueResult.ADDED, queue.enqueueDetailed(ctx, first));
        assertEquals(OfferQueue.EnqueueResult.REPLACED, queue.enqueueDetailed(ctx, retry));
        assertEquals(queue.keyOf(retry), queue.keyOf(queue.find(ctx, "same")));
        assertEquals(OfferQueue.EnqueueResult.DUPLICATE, queue.enqueueDetailed(ctx, first));
        assertEquals(queue.keyOf(retry), queue.keyOf(queue.find(ctx, "same")));
    }

    @Test public void delayedOriginalWithDifferentRequestCannotReplaceNewerDeadline() {
        JSONObject retry = offer("same", "new-request", 120);
        JSONObject delayed = offer("same", "old-request", 60);
        assertTrue(queue.enqueue(ctx, retry));
        assertEquals(OfferQueue.EnqueueResult.DUPLICATE, queue.enqueueDetailed(ctx, delayed));
        assertEquals("new-request", queue.find(ctx, "same").optString("booking_request_id"));
    }

    @Test public void retryCannotReplaceWhileAtomicAcceptanceIsInFlight() {
        JSONObject first = offer("same", "same-request", 60);
        queue.enqueue(ctx, first);
        assertTrue(queue.beginAcceptance(ctx, "same"));
        assertEquals(OfferQueue.EnqueueResult.DUPLICATE, queue.enqueueDetailed(ctx, offer("same", "same-request", 120)));
        queue.endAcceptance(ctx, "same");
        assertEquals(OfferQueue.EnqueueResult.REPLACED, queue.enqueueDetailed(ctx, offer("same", "same-request", 120)));
    }
}
