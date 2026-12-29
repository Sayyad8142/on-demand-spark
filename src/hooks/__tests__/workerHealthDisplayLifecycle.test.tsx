import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PushHealthState } from '../usePushHealthGuard';
const h = vi.hoisted(() => {
  const device = vi.fn(async () => ({ battery_optimized: false, overlay_granted: true }));
  Object.defineProperty(window, 'Capacitor', { configurable: true, value: { Plugins: { AuthBridge: { getDeviceContext: device } } } });
  return { device, channel: vi.fn(async () => 'ok'), callbacks: [] as ((state: { isActive: boolean }) => void)[], remove: vi.fn() };
});
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: async (_: string, cb: typeof h.callbacks[number]) => { h.callbacks.push(cb); return { remove: h.remove }; } } }));
vi.mock('@/lib/permissions', () => ({ checkBookingChannel: h.channel }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/diagnosticsSync', () => ({ recordDiagnostic: vi.fn() }));
import { useWorkerHealth } from '../useWorkerHealth';
afterEach(() => { cleanup(); vi.useRealTimers(); });
it('stops local display checks in native background, resumes once and removes its timers', async () => {
  vi.useFakeTimers();
  const hook = renderHook(() => useWorkerHealth(undefined, {} as PushHealthState));
  await act(async () => {});
  expect(h.device).toHaveBeenCalledOnce(); expect(h.channel).toHaveBeenCalledOnce();
  act(() => { h.callbacks.forEach(cb => cb({ isActive: false })); });
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(h.device).toHaveBeenCalledOnce(); expect(h.channel).toHaveBeenCalledOnce();
  await act(async () => { h.callbacks.forEach(cb => cb({ isActive: true })); });
  expect(h.device).toHaveBeenCalledTimes(2); expect(h.channel).toHaveBeenCalledTimes(2);
  hook.unmount(); expect(vi.getTimerCount()).toBe(0); expect(h.remove).toHaveBeenCalledTimes(2);
});