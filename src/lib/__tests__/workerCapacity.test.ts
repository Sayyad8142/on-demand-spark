import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ native: false, callbacks: [] as ((state: { isActive: boolean }) => void)[] }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => h.native } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: async (_event: string, callback: (state: { isActive: boolean }) => void) => { h.callbacks.push(callback); return { remove: async () => {} }; } } }));
import { startReadLoop } from '../readLoop';
const stops: (() => void)[] = [];
beforeEach(() => {
  vi.useFakeTimers(); h.native = false; h.callbacks = [];
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});
afterEach(() => { stops.splice(0).forEach(stop => stop()); vi.useRealTimers(); });
it.each([1, 10, 50, 100, 500])('models %i online workers with six healthy recovery calls per minute and no overlap', async workers => {
  let calls = 0, active = 0, highest = 0;
  for (let i = 0; i < workers; i++) stops.push(startReadLoop({ intervalMs: 10_000, read: async () => { calls++; active++; highest = Math.max(highest, active); await Promise.resolve(); active--; return true; } }));
  await vi.advanceTimersByTimeAsync(59_999);
  expect(calls).toBe(workers * 6);
  expect(highest).toBeLessThanOrEqual(workers);
  expect(active).toBe(0);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  window.dispatchEvent(new Event('offline'));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(calls).toBe(workers * 6);
});
it('retains 30-second native background recovery for a modeled 500-worker fleet', async () => {
  h.native = true; let calls = 0;
  for (let i = 0; i < 500; i++) stops.push(startReadLoop({ intervalMs: 10_000, backgroundIntervalMs: 30_000, read: async () => { calls++; return true; } }));
  await vi.advanceTimersByTimeAsync(0);
  h.callbacks.forEach(callback => callback({ isActive: false }));
  await vi.advanceTimersByTimeAsync(59_999);
  expect(calls).toBe(1000);
});