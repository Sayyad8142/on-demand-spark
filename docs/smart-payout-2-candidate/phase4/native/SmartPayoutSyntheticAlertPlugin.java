package app.didisnow.worker;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Staging-copy-only local tone. No bookings, Firebase, notifications, service or persistence. */
@CapacitorPlugin(name = "SmartPayoutSyntheticAlert")
public class SmartPayoutSyntheticAlertPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ToneGenerator tone;
    private AudioManager manager;
    private AudioFocusRequest focus;
    private final Runnable end = this::stop;
    private void stop() {
        handler.removeCallbacks(end);
        if (tone != null) { tone.stopTone(); tone.release(); tone = null; }
        if (manager != null && focus != null) manager.abandonAudioFocusRequest(focus);
        focus = null;
    }
    @PluginMethod public void play(PluginCall call) {
        if (!BuildConfig.APPLICATION_ID.equals("app.didisnow.worker.smartpayoutcandidate")) {
            call.reject("candidate_only"); return;
        }
        if (android.os.Build.VERSION.SDK_INT < 26) { call.reject("audio_focus_unavailable"); return; }
        getActivity().runOnUiThread(() -> {
            stop();
            try {
                manager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setOnAudioFocusChangeListener(change -> { if (change < 0) stop(); }, handler).build();
                if (manager.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                    stop(); call.reject("audio_focus_unavailable"); return;
                }
                tone = new ToneGenerator(AudioManager.STREAM_ALARM, 35);
                if (!tone.startTone(ToneGenerator.TONE_PROP_BEEP, 1800)) {
                    stop(); call.reject("tone_unavailable"); return;
                }
                handler.postDelayed(end, 2000);
                JSObject result = new JSObject(); result.put("requested", true); call.resolve(result);
            } catch (RuntimeException e) { stop(); call.reject("audio_unavailable"); }
        });
    }
    @Override protected void handleOnPause() { stop(); }
    @Override protected void handleOnDestroy() { stop(); }
}
