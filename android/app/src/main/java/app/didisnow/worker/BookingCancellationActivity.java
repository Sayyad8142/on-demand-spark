package app.didisnow.worker;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.media.AudioAttributes;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/** Existing red cancellation activity, now reachable only with a fresh verified own-booking grant. */
public class BookingCancellationActivity extends Activity {
  private TextToSpeech tts;
  private Vibrator vibrator;
  private int spoken = 0;
  private boolean destroyed = false;
  private ConfirmedCancellation.Verified verified;
  private final Handler handler = new Handler(Looper.getMainLooper());

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    verified = ConfirmedCancellation.consume(this, getIntent().getStringExtra("booking_id"));
    if (verified == null) { finish(); return; }
    showAlert();
  }

  @Override protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    ConfirmedCancellation.Verified next = ConfirmedCancellation.consume(this, intent.getStringExtra("booking_id"));
    if (next == null) return;
    stop(); destroyed = false; spoken = 0; verified = next; setIntent(intent); showAlert();
  }

  private String language() { return getSharedPreferences("CapacitorStorage", MODE_PRIVATE).getString("worker_language", "en"); }
  private String text(String en, String hi, String te) { return "hi".equals(language()) ? hi : "te".equals(language()) ? te : en; }
  private TextView line(String value, int size) {
    TextView view = new TextView(this); view.setText(value); view.setTextColor(Color.WHITE);
    view.setTextSize(size); view.setTypeface(Typeface.DEFAULT_BOLD); view.setGravity(Gravity.CENTER); view.setPadding(0, 12, 0, 12); return view;
  }
  private void showAlert() {
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
    if (android.os.Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setGravity(Gravity.CENTER);
    root.setPadding(32, 32, 32, 32); root.setBackgroundColor(Color.rgb(220, 38, 38));
    root.addView(line("×", 64));
    root.addView(line(text("BOOKING CANCELLED", "बुकिंग रद्द हो गई", "బుకింగ్ రద్దు చేయబడింది"), 32));
    root.addView(line(text("Booking ID: ", "बुकिंग आईडी: ", "బుకింగ్ ID: ") + verified.getId(), 14));
    if (!verified.getTime().isEmpty()) root.addView(line(verified.getTime() + " IST", 18));
    root.addView(line(verified.getStarted() ? text("Contact Support", "सपोर्ट से संपर्क करें", "సపోర్ట్‌ను సంప్రదించండి") : text("Do not go to the flat", "फ्लैट पर न जाएं", "ఫ్లాట్‌కు వెళ్లవద్దు"), 22));
    Button ok = new Button(this); ok.setText(text("OK, Understood", "ठीक है, समझ गया", "సరే, అర్థమైంది")); ok.setAllCaps(false); ok.setTextSize(20); ok.setTextColor(Color.rgb(220,38,38));
    ok.setOnClickListener(v -> finish()); root.addView(ok, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    setContentView(root); startVoice();
  }
  private void startVoice() {
    try {
      vibrator = (Vibrator)getSystemService(VIBRATOR_SERVICE);
      if (vibrator != null) {
        long[] pattern = {0, 400, 150, 400, 150, 800};
        if (android.os.Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1)); else vibrator.vibrate(pattern, -1);
      }
    } catch (Exception ignored) {}
    tts = new TextToSpeech(this, status -> handler.post(() -> {
      if (destroyed || tts == null || status != TextToSpeech.SUCCESS) return;
      tts.setLanguage(new Locale("en", "IN")); tts.setSpeechRate(0.95f);
      tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        public void onStart(String id) {}
        public void onDone(String id) { handler.post(() -> { spoken++; if (CancellationSignalRules.shouldSpeak(spoken)) speakOnce(); }); }
        public void onError(String id) { /* No replay after an unknown audio outcome. */ }
      });
      speakOnce();
    }));
  }
  private void speakOnce() {
    if (!destroyed && tts != null && CancellationSignalRules.shouldSpeak(spoken)) tts.speak("Booking Cancelled", TextToSpeech.QUEUE_ADD, null, "cancel-" + spoken);
  }
  private void stop() {
    destroyed = true; handler.removeCallbacksAndMessages(null);
    if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
    if (vibrator != null) vibrator.cancel();
  }
  @Override protected void onResume() { super.onResume(); if (verified != null && !ConfirmedCancellation.isCurrent(this, verified)) finish(); }
  @Override protected void onDestroy() { stop(); super.onDestroy(); }
}
