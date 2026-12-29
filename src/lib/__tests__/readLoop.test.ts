import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ native: false, listener: null as null | ((s: { isActive: boolean }) => void), remove: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => h.native } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: async (_: string, fn: typeof h.listener) => { h.listener = fn; return { remove: h.remove }; } } }));
import { startReadLoop } from '../readLoop';
let stop: (() => void) | undefined;
beforeEach(() => { vi.useFakeTimers(); h.native = false; h.listener = null; vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(0); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
afterEach(() => { stop?.(); stop = undefined; vi.restoreAllMocks(); vi.useRealTimers(); });
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
it('keeps one in-flight read and one timer despite repeated wake events', async () => {
  let finish!: () => void; const read = vi.fn(() => new Promise<void>(r => { finish = r; }));
  stop = startReadLoop({ read, intervalMs: 10_000 }); await tick();
  for (let i=0;i<20;i++) window.dispatchEvent(new Event('online'));
  await tick(50_000); expect(read).toHaveBeenCalledTimes(1);
  finish(); await tick(); await tick(10_000); expect(read).toHaveBeenCalledTimes(2);
});
it('stops web-hidden/network-offline reads and immediately recovers', async () => {
  const read = vi.fn().mockResolvedValue(true); stop = startReadLoop({ read, intervalMs: 10_000 }); await tick();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); await tick(60_000); expect(read).toHaveBeenCalledTimes(1);
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); await tick(); expect(read).toHaveBeenCalledTimes(2);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }); window.dispatchEvent(new Event('offline')); await tick(60_000); expect(read).toHaveBeenCalledTimes(2);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); window.dispatchEvent(new Event('online')); await tick(); expect(read).toHaveBeenCalledTimes(3);
});
it('preserves native booking backup at 30s, without display polling in background', async () => {
  h.native = true; const read = vi.fn().mockResolvedValue(true);
  stop = startReadLoop({ read, intervalMs: 10_000, backgroundIntervalMs: 30_000 }); await tick();
  h.listener?.({ isActive: false }); await tick(30_000); expect(read).toHaveBeenCalledTimes(2);
  stop(); await tick(60_000); expect(read).toHaveBeenCalledTimes(2); expect(h.remove).toHaveBeenCalledOnce();
});
it('backs off outage polling 20/40/60 seconds and resumes normal 10s after recovery', async () => {
  const read = vi.fn().mockResolvedValue(false); stop = startReadLoop({ read, intervalMs: 10_000 }); await tick();
  await tick(19_999); expect(read).toHaveBeenCalledTimes(1); await tick(1); expect(read).toHaveBeenCalledTimes(2);
  await tick(40_000); expect(read).toHaveBeenCalledTimes(3); await tick(60_000); expect(read).toHaveBeenCalledTimes(4);
  read.mockResolvedValue(true); window.dispatchEvent(new Event('online')); await tick(); expect(read).toHaveBeenCalledTimes(5);
  await tick(10_000); expect(read).toHaveBeenCalledTimes(6);
});
it('bounds nonessential failures to three until reopen/reconnect', async () => {
  const read = vi.fn().mockRejectedValue(new Error('unavailable')); stop = startReadLoop({ read, intervalMs: 60_000, maxFailures: 3 });
  await tick(3_600_000); expect(read).toHaveBeenCalledTimes(3); window.dispatchEvent(new Event('online')); await tick(); expect(read).toHaveBeenCalledTimes(4);
});
it('aborts late work and removes all wake listeners on unmount', async () => {
  let signal!: AbortSignal; const read = vi.fn(async (s: AbortSignal) => { signal=s; }); stop=startReadLoop({ read, intervalMs:10_000,events:['offers'] }); await tick(); stop();
  expect(signal.aborted).toBe(true); window.dispatchEvent(new Event('offers')); window.dispatchEvent(new Event('online')); await tick(60_000); expect(read).toHaveBeenCalledTimes(1);
});
