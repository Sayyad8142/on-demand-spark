import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
const h = vi.hoisted(() => ({ rpc: vi.fn(), getSession: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => ({ abortSignal: () => h.rpc(...a) }), auth: { getSession: () => h.getSession() } } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }));
import { useVerifiedAppOpen } from '../useVerifiedAppOpen';
import { setStartupAccount, invalidateStartupAccount } from '@/lib/startupSession';

describe('useVerifiedAppOpen original-time recovery', () => {
  beforeEach(() => {
    vi.useRealTimers(); vi.clearAllMocks(); setStartupAccount('u1');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    h.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } }); h.rpc.mockResolvedValue({ data: { success: true }, error: null });
  });
  afterEach(() => { invalidateStartupAccount(); vi.useRealTimers(); });
  it('records original foreground timestamp with event ID once, not legacy server-time RPC', async () => {
    renderHook(() => useVerifiedAppOpen('u1'));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledOnce());
    const [name, body] = h.rpc.mock.calls[0];
    expect(name).toBe('record_verified_app_open_observed'); expect(Date.parse(body._observed_at)).toBeLessThanOrEqual(Date.now()); expect(body._event_id).toMatch(/^[0-9a-f-]{36}$/);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(h.rpc).toHaveBeenCalledOnce();
  });
  it('never records for guests, background starts or wrong-account sessions', async () => {
    renderHook(() => useVerifiedAppOpen(undefined)); renderHook(() => useVerifiedAppOpen('u1', true));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); renderHook(() => useVerifiedAppOpen('u1'));
    await Promise.resolve(); expect(h.rpc).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    h.getSession.mockResolvedValue({ data: { session: { user: { id: 'other' } } } }); renderHook(() => useVerifiedAppOpen('u1'));
    await waitFor(() => expect(h.getSession).toHaveBeenCalled()); expect(h.rpc).not.toHaveBeenCalled();
  });
  it('offline recovery sends the original observed time, not reconnection time', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    renderHook(() => useVerifiedAppOpen('u1'));
    const started = Date.now();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledOnce());
    expect(Date.parse(h.rpc.mock.calls[0][1]._observed_at)).toBeLessThanOrEqual(started);
  });
  it('temporary errors retry twice with the identical timestamp and id, then stop', async () => {
    vi.useFakeTimers(); h.rpc.mockResolvedValue({ data: null, error: { code: '503' } });
    renderHook(() => useVerifiedAppOpen('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(h.rpc).toHaveBeenCalledTimes(3); expect(h.rpc.mock.calls[1][1]).toEqual(h.rpc.mock.calls[0][1]); expect(h.rpc.mock.calls[2][1]).toEqual(h.rpc.mock.calls[0][1]);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); }); expect(h.rpc).toHaveBeenCalledTimes(3);
  });
  it('missing additive backend is final and never falls back to fabricated server time', async () => {
    vi.useFakeTimers(); h.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } }); renderHook(() => useVerifiedAppOpen('u1'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); }); expect(h.rpc).toHaveBeenCalledTimes(1);
  });
  it('stalled session lookup cannot upload after logout and account switch', async () => {
    let finish!: (x: unknown) => void; h.getSession.mockImplementation(() => new Promise(r => { finish = r; }));
    renderHook(() => useVerifiedAppOpen('u1'));
    await waitFor(() => expect(h.getSession).toHaveBeenCalledOnce());
    invalidateStartupAccount(); setStartupAccount('u2'); finish({ data: { session: { user: { id: 'u1' } } } });
    await act(async () => { await Promise.resolve(); }); expect(h.rpc).not.toHaveBeenCalled();
  });
});
