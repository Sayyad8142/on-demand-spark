package app.didisnow.worker;

import android.content.Context;
import android.util.Base64;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import java.lang.reflect.Field;
import java.util.Map;
import android.content.Intent;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import org.robolectric.Robolectric;
import org.robolectric.Shadows;
import org.robolectric.shadows.ShadowTextToSpeech;
import static org.junit.Assert.*;

/** Local synthetic session/grant tests. Never invokes the HTTP verifier. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk=28, manifest=Config.NONE)
public class ConfirmedCancellationTest {
  private Context ctx;
  private final String id = "11111111-2222-4333-8444-555555555555";
  private String jwt;
  @SuppressWarnings("unchecked") private Map<String, ConfirmedCancellation.Verified> grants() throws Exception {
    Field f = ConfirmedCancellation.class.getDeclaredField("grants"); f.setAccessible(true);
    return (Map<String, ConfirmedCancellation.Verified>) f.get(ConfirmedCancellation.INSTANCE);
  }
  @Before public void setup() throws Exception {
    ctx = RuntimeEnvironment.getApplication(); NativeAccountLifetime.invalidate(); grants().clear();
    ctx.getSharedPreferences("confirmed_cancellations_v1", 0).edit().clear().commit();
    String payload = "{\"exp\":" + (System.currentTimeMillis()/1000 + 3600) + "}";
    jwt = "synthetic." + Base64.encodeToString(payload.getBytes(), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING) + ".not-a-real-signature";
    ctx.getSharedPreferences("CapacitorStorage",0).edit().clear().putString("didi_session", "{\"access_token\":\"" + jwt + "\"}").commit();
  }
  private ConfirmedCancellation.Verified verified() { return new ConfirmedCancellation.Verified(id,"own","2026-12-27 17:30:00",false,NativeAccountLifetime.capture(),jwt,"22222222-2222-4222-8222-222222222222"); }

  @Test public void authenticatedSnapshotUsesServerStartedAndImmutableEvent() throws Exception {
    org.json.JSONObject row = new org.json.JSONObject("{\"id\":\""+id+"\",\"status\":\"cancelled\",\"worker_id\":\"33333333-3333-4333-8333-333333333333\",\"cancellation_event_id\":\"22222222-2222-4222-8222-222222222222\",\"cancelled_at\":\"2026-12-27T17:30:00Z\",\"ownership_source\":\"cancellation_snapshot\",\"started\":true}");
    ConfirmedCancellation.Verified v = ConfirmedCancellation.parseSnapshot(row,id,NativeAccountLifetime.capture(),jwt);
    assertNotNull(v); assertTrue(v.getStarted());
    row.remove("cancellation_event_id"); assertNull(ConfirmedCancellation.parseSnapshot(row,id,NativeAccountLifetime.capture(),jwt));
  }
  @Test public void arbitraryIntentCannotOpenCancellation() { assertNull(ConfirmedCancellation.consume(ctx,id)); assertNull(ConfirmedCancellation.consume(ctx,null)); }
  @Test public void onlyActualActivityConsumptionMarksSeenAndDedupes() throws Exception {
    ConfirmedCancellation.Verified v = verified(); grants().put(id,v);
    assertFalse(ctx.getSharedPreferences("confirmed_cancellations_v1",0).getBoolean("shown:own:22222222-2222-4222-8222-222222222222",false));
    assertNotNull(ConfirmedCancellation.consume(ctx,id));
    grants().put(id,v); assertNull(ConfirmedCancellation.consume(ctx,id));
  }
  @Test public void logoutInvalidatesAnAlreadyVerifiedGrant() throws Exception {
    grants().put(id,verified()); NativeAccountLifetime.invalidate(); assertNull(ConfirmedCancellation.consume(ctx,id));
  }
  @Test public void sessionReplacementInvalidatesAnAlreadyVerifiedGrant() throws Exception {
    grants().put(id,verified()); ctx.getSharedPreferences("CapacitorStorage",0).edit().clear().commit();
    assertNull(ConfirmedCancellation.consume(ctx,id));
  }
  @Test public void realActivityRequestsExactlyThreeSinglePhraseUtterances() throws Exception {
    grants().put(id,verified());
    BookingCancellationActivity activity = Robolectric.buildActivity(BookingCancellationActivity.class,
      new Intent(ctx,BookingCancellationActivity.class).putExtra("booking_id",id)).create().get();
    TextToSpeech engine = ShadowTextToSpeech.getLastTextToSpeechInstance(); assertNotNull(engine);
    ShadowTextToSpeech voice = Shadows.shadowOf(engine);
    voice.getOnInitListener().onInit(TextToSpeech.SUCCESS);
    Shadows.shadowOf(Looper.getMainLooper()).idle();
    assertEquals(java.util.Arrays.asList("Booking Cancelled", "Booking Cancelled", "Booking Cancelled"), voice.getSpokenTextList());
    activity.finish();
  }
}