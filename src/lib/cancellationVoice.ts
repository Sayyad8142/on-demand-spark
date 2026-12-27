/** Cancellation-only speech: one phrase, exactly three utterances. No legacy multi-phrase recording. */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
const PHRASE = "Booking Cancelled";
const REPEATS = 3;
const nativeVoice = registerPlugin<{
  speak(o: { text: string; repeats: number }): Promise<{ started: boolean }>;
  stop(): Promise<void>;
  addListener(name: string, cb: () => void): Promise<PluginListenerHandle>;
}>("CancellationVoice");
let isPlaying = false;
let generation = 0;
let listener: PluginListenerHandle | undefined;
let startTimer: number | undefined;
function finish() {
  isPlaying = false;
  if (startTimer !== undefined) window.clearTimeout(startTimer);
  startTimer = undefined;
  void listener?.remove(); listener = undefined;
}
async function webSpeech(held: number) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") { finish(); return; }
  synth.cancel();
  for (let i = 0; i < REPEATS; i++) {
    if (!isPlaying || generation !== held) return;
    await new Promise<void>(resolve => {
      const utterance = new SpeechSynthesisUtterance(PHRASE);
      utterance.lang = "en-IN"; utterance.rate = 0.95; utterance.volume = 1;
      utterance.onend = () => resolve(); utterance.onerror = () => resolve();
      synth.speak(utterance);
    });
  }
  if (generation === held) finish();
}
export function startCancellationVoice() {
  if (isPlaying) return;
  isPlaying = true; const held = ++generation;
  const fallback = () => {
    try { navigator.vibrate?.([400, 150, 400, 150, 800]); } catch { /* optional browser support */ }
    startTimer = window.setTimeout(() => { if (generation === held && isPlaying) void webSpeech(held); }, 350);
  };
  if (!Capacitor.isNativePlatform()) { fallback(); return; }
  void (async () => {
    try {
      const handle = await nativeVoice.addListener("cancellationVoiceFinished", () => { if (generation === held) finish(); });
      if (generation !== held || !isPlaying) { await handle.remove(); return; }
      listener = handle;
      const reply = await nativeVoice.speak({ text: PHRASE, repeats: REPEATS });
      if (reply.started === false && generation === held) finish();
    } catch {
      if (generation === held && isPlaying) fallback();
    }
  })();
}
export function stopCancellationVoice() {
  generation++; finish();
  if (Capacitor.isNativePlatform()) void nativeVoice.stop().catch(() => {});
  try { window.speechSynthesis?.cancel(); navigator.vibrate?.(0); } catch { /* optional browser support */ }
}
export function isCancellationVoicePlaying() { return isPlaying; }
