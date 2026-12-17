import { beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => {
  const current = vi.fn(), pending = vi.fn(), clear = vi.fn(), user = vi.fn(), from = vi.fn();
  const previous = window.Capacitor;
  window.Capacitor = { Plugins: { AuthBridge: { getCurrentFCMToken: current, getPendingFCMToken: pending, clearPendingFCMToken: clear } } } as never;
  return { current, pending, clear, user, from, previous };
});
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: {} }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: h.user }, from: h.from } }));
import { clearPendingNativeFcmToken, getCurrentNativeFcmToken, syncTokenToBackend } from '../pushToken';
import { setStartupAccount } from '../startupSession';
beforeEach(() => { vi.clearAllMocks(); setStartupAccount('worker'); h.user.mockResolvedValue({data:{user:{id:'worker'}},error:null}); });
afterAll(() => { window.Capacitor = h.previous; });
describe('actual native-token ownership adapter', () => {
  it('rejects an obsolete token callback before any backend write', async () => {
    h.current.mockResolvedValue({token:'new-current'});
    expect(await syncTokenToBackend('obsolete','worker','rotation')).toBe(false); expect(h.from).not.toHaveBeenCalled();
  });
  it('Firebase retrieval error never represents an old pending copy as current', async () => {
    h.current.mockRejectedValue(new Error('play services unavailable')); h.pending.mockResolvedValue({token:'old-copy'});
    expect(await getCurrentNativeFcmToken()).toBeNull(); expect(h.pending).not.toHaveBeenCalled();
  });
  it('clears only the pending token that was actually synchronized', async () => {
    h.clear.mockResolvedValue({ok:true}); await clearPendingNativeFcmToken('synced-token');
    expect(h.clear).toHaveBeenCalledWith({expectedToken:'synced-token'});
  });
});
