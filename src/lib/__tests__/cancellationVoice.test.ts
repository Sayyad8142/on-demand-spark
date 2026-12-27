import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }));
import { startCancellationVoice, stopCancellationVoice, isCancellationVoicePlaying } from "../cancellationVoice";
const phrases: string[] = [];
beforeEach(() => {
  vi.useFakeTimers(); phrases.length = 0;
  vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; onend?: () => void; constructor(text: string) { this.text = text; } });
  vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), speak: (u: { text: string; onend?: () => void }) => { phrases.push(u.text); u.onend?.(); } });
});
afterEach(() => { stopCancellationVoice(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it("says Booking Cancelled exactly three times despite simultaneous duplicate calls", async () => {
  startCancellationVoice(); startCancellationVoice();
  await vi.runAllTimersAsync();
  expect(phrases).toEqual(["Booking Cancelled", "Booking Cancelled", "Booking Cancelled"]);
  expect(isCancellationVoicePlaying()).toBe(false);
});
it("a subsequent distinct cancellation is not silenced by the previous completed speech", async () => {
  startCancellationVoice(); await vi.runAllTimersAsync();
  startCancellationVoice(); await vi.runAllTimersAsync();
  expect(phrases).toHaveLength(6);
});
it("acknowledging before playback stops queued speech", async () => {
  startCancellationVoice(); stopCancellationVoice(); await vi.runAllTimersAsync();
  expect(phrases).toEqual([]);
});