import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
const h = vi.hoisted(() => ({ token: vi.fn(), sync: vi.fn(), clear: vi.fn(), register: vi.fn(), listeners: new Map<string, (e?: { value?: string }) => void>(), remove: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: async (name: string, fn: (e?: { value?: string }) => void) => { h.listeners.set(name, fn); return { remove: h.remove }; } } }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: { addListener: async (name: string, fn: (e?: { value?: string }) => void) => { h.listeners.set(name, fn); return { remove: h.remove }; } } }));
vi.mock('@/lib/pushToken', () => ({ getCurrentNativeFcmToken: h.token, syncTokenToBackend: h.sync, clearPendingNativeFcmToken: h.clear, waitForNativeFcmToken: h.register }));
import { useFCMTokenSync } from '../useFCMTokenSync';
import { setStartupAccount, invalidateStartupAccount } from '@/lib/startupSession';
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); setStartupAccount('u1'); h.listeners.clear(); h.token.mockResolvedValue('current-token'); h.sync.mockResolvedValue(true); h.clear.mockResolvedValue(undefined); Object.defineProperty(document,'visibilityState',{ configurable:true,value:'visible' }); Object.defineProperty(navigator,'onLine',{configurable:true,value:true}); });
afterEach(() => { invalidateStartupAccount(); vi.useRealTimers(); });
describe('foreground token synchronization', () => {
  it('checks the current token on open and resume without cached health short-circuit or regeneration', async () => {
    renderHook(() => useFCMTokenSync('u1')); await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(h.token).toHaveBeenCalledOnce(); expect(h.sync).toHaveBeenCalledWith('current-token','u1','foreground-connectivity'); expect(h.register).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); document.dispatchEvent(new Event('visibilitychange')); });
    expect(h.token).toHaveBeenCalledTimes(2); expect(h.clear).toHaveBeenCalledWith('current-token');
  });
  it('retries temporary errors twice, then stops with no continuous poller', async () => {
    h.sync.mockResolvedValue(false); renderHook(() => useFCMTokenSync('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); }); expect(h.sync).toHaveBeenCalledTimes(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(60 * 60_000); }); expect(h.sync).toHaveBeenCalledTimes(3);
  });
  it('recovers offline→online and token rotation', async () => {
    Object.defineProperty(navigator,'onLine',{configurable:true,value:false}); renderHook(() => useFCMTokenSync('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); }); expect(h.sync).not.toHaveBeenCalled();
    Object.defineProperty(navigator,'onLine',{configurable:true,value:true}); await act(async () => { await vi.advanceTimersByTimeAsync(1500); window.dispatchEvent(new Event('online')); });
    expect(h.sync).toHaveBeenCalledOnce(); h.token.mockResolvedValue('rotated-token');
    await act(async () => { h.listeners.get('registration')?.(); }); expect(h.sync).toHaveBeenLastCalledWith('rotated-token','u1','foreground-connectivity');
  });
  it('delayed Firebase callback after logout cannot synchronize or clear a new token', async () => {
    let finish!: (v: string) => void; h.token.mockImplementation(() => new Promise(r => { finish=r; })); renderHook(() => useFCMTokenSync('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); }); invalidateStartupAccount(); setStartupAccount('u2');
    await act(async () => { finish('old-token'); }); expect(h.sync).not.toHaveBeenCalled(); expect(h.clear).not.toHaveBeenCalled();
  });
  it('duplicate same-token registration callbacks cannot create an infinite retry loop', async () => {
    h.sync.mockResolvedValue(false); renderHook(() => useFCMTokenSync('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(500); h.listeners.get('registration')?.({value:'current-token'}); h.listeners.get('registration')?.({value:'current-token'}); await vi.advanceTimersByTimeAsync(60_000); });
    const calls=h.sync.mock.calls.length; expect(calls).toBeLessThanOrEqual(5);
    await act(async () => { h.listeners.get('registration')?.({value:'current-token'}); await vi.advanceTimersByTimeAsync(60_000); }); expect(h.sync).toHaveBeenCalledTimes(calls);
  });
  it('a stalled bridge is bounded and finite, and retries after network recovery', async () => {
    h.token.mockImplementation(() => new Promise(() => {})); renderHook(() => useFCMTokenSync('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); }); expect(h.token).toHaveBeenCalledTimes(3);
    await act(async () => { window.dispatchEvent(new Event('online')); }); expect(h.token).toHaveBeenCalledTimes(4);
  });
});
