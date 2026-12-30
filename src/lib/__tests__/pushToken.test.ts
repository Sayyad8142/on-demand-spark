import { beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  permission: vi.fn(), register: vi.fn(), listeners: new Map<string, (v: unknown) => void>(),
  remove: vi.fn(), user: vi.fn(), from: vi.fn(), ownId:vi.fn(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: {
  checkPermissions: h.permission, requestPermissions: h.permission, register: h.register,
  addListener: async (name: string, cb: (v: unknown) => void) => { h.listeners.set(name, cb); return { remove: h.remove }; },
} }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: h.user }, from: h.from } }));
vi.mock('@/lib/installedVersion', () => ({ getInstalledVersionSync: () => ({ version: 'test' }) }));
vi.mock('@/lib/ownWorker',()=>({ownWorkerId:h.ownId}));
import { ensurePushPermission, syncTokenToBackend, waitForNativeFcmToken } from '../pushToken';
import { setStartupAccount, invalidateStartupAccount } from '../startupSession';
beforeEach(() => { setStartupAccount('current'); vi.clearAllMocks(); h.listeners.clear(); h.permission.mockResolvedValue({ receive: 'granted' }); h.ownId.mockResolvedValue('own-worker'); });
describe('Android push registration', () => {
  it('permission-check errors are not reported as denied permission', async () => {
    h.permission.mockRejectedValue(new Error('bridge unavailable'));
    await expect(ensurePushPermission('test')).rejects.toThrow('Notification permission could not be checked');
  });
  it('reads native permission rather than browser permission', async () => {
    expect(await ensurePushPermission('test')).toBe(true); expect(h.permission).toHaveBeenCalledOnce();
  });
  it('captures immediate registration events with listeners installed first', async () => {
    h.register.mockImplementation(async () => h.listeners.get('registration')?.({ value: 'fresh-device-token' }));
    expect(await waitForNativeFcmToken({ reason: 'retry', timeoutMs: 50 })).toBe('fresh-device-token');
    expect(h.remove).toHaveBeenCalledTimes(2);
  });
  it('registration failure returns no token and cleans both listeners', async () => {
    h.register.mockImplementation(async () => h.listeners.get('registrationError')?.({ error: 'firebase_unavailable' }));
    expect(await waitForNativeFcmToken({ reason: 'retry', timeoutMs: 50 })).toBeNull();
    expect(h.remove).toHaveBeenCalledTimes(2);
  });
  it('refuses to synchronize against an account different from the verified session', async () => {
    h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null });
    expect(await syncTokenToBackend('device-token', 'old-account', 'test')).toBe(false);
    expect(h.from).not.toHaveBeenCalled();
  });
  function workerMock(baseline = { id: 'own-worker', fcm_token: 'old', fcm_token_status: 'active', fcm_token_updated_at: null }) {
    const update = vi.fn(), upsert = vi.fn().mockResolvedValue({ error: null }), eq = vi.fn();
    let reads = 0;
    type Saved = { data: { id: string }[]; error: null };
    interface Chain {
      eq: (...a: unknown[]) => Chain; is: () => Chain; abortSignal: () => Chain; select: () => Chain;
      maybeSingle: () => Promise<{ data: typeof baseline | { fcm_token: string }; error: null }>;
      then: (resolve: (value: Saved) => unknown) => Promise<unknown>;
    }
    const chain: Chain = { eq: (...a: unknown[]) => { eq(...a); return chain; }, is: vi.fn(() => chain), abortSignal: () => chain,
      maybeSingle: () => Promise.resolve({ data: reads++ === 0 ? baseline : { fcm_token: 'device-token' }, error: null }),
      select: () => chain, then: (resolve: (value: Saved) => unknown) => Promise.resolve({ data: [{ id: 'own-worker' }], error: null }).then(resolve) };
    h.from.mockImplementation((table) => table === 'workers' ? { select: () => chain, update: (p: unknown) => { update(p); return chain; } } : { upsert: (p: unknown) => { upsert(p); return chain; } });
    return { update, upsert, eq, chain };
  }
  it('saves only the logged-in worker using a compare-and-swap, without claiming delivery', async () => {
    h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null });
    const m = workerMock(); expect(await syncTokenToBackend('device-token', 'current', 'test')).toBe(true);
    expect(m.eq).toHaveBeenCalledWith('user_id', 'current'); expect(m.eq).toHaveBeenCalledWith('fcm_token', 'old');
    expect(m.eq).toHaveBeenCalledWith('id','own-worker');
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ fcm_token: 'device-token', fcm_token_status: 'active', fcm_token_platform: 'android' }));
    for (const field of ['last_app_opened_at', 'last_verified_app_open_at', 'notification_health', 'no_ack_count', 'availability_state', 'is_available']) expect(m.update.mock.calls[0][0]).not.toHaveProperty(field);
  });
  it('same token sync requests are single-flight across repair and resume callers', async () => {
    h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null }); const m = workerMock();
    const a = syncTokenToBackend('device-token','current','resume'), b = syncTokenToBackend('device-token','current','repair');
    expect(a).toBe(b); expect(await a).toBe(true); expect(m.update).toHaveBeenCalledOnce();
  });
  it('unchanged healthy token does not rewrite timestamps or regenerate registration', async () => {
    h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null }); const m = workerMock({ id: 'own-worker', fcm_token: 'device-token', fcm_token_status: 'active', fcm_token_updated_at: null });
    expect(await syncTokenToBackend('device-token','current','open')).toBe(true); expect(m.update).not.toHaveBeenCalled(); expect(h.register).not.toHaveBeenCalled();
  });
  it('never reactivates the same invalid token just because Firebase returns a cached copy', async () => {
    h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null }); const m = workerMock({ id: 'own-worker', fcm_token: 'device-token', fcm_token_status: 'invalid', fcm_token_updated_at: null });
    expect(await syncTokenToBackend('device-token','current','open')).toBe(false); expect(m.update).not.toHaveBeenCalled();
  });
  it('account invalidation during pending authentication prevents all token writes', async () => {
    let finish!: (v: unknown) => void; h.user.mockImplementation(() => new Promise(r => { finish = r; }));
    const p = syncTokenToBackend('device-token','current','test'); await vi.waitFor(() => expect(h.user).toHaveBeenCalled());
    invalidateStartupAccount(); setStartupAccount('next'); finish({ data: { user: { id: 'current' } }, error: null });
    expect(await p).toBe(false); expect(h.from).not.toHaveBeenCalled();
  });
  it('fresh-registration identity cannot register a token against an archived row',async()=>{
    h.user.mockResolvedValue({data:{user:{id:'current'}},error:null});h.ownId.mockResolvedValue(null);
    expect(await syncTokenToBackend('device-token','current','test')).toBe(false);expect(h.from).not.toHaveBeenCalled();
  });
  it('an identity outage cannot register a token or query an old profile',async()=>{
    h.user.mockResolvedValue({data:{user:{id:'current'}},error:null});h.ownId.mockRejectedValue(new Error('unavailable'));
    expect(await syncTokenToBackend('device-token','current','test')).toBe(false);expect(h.from).not.toHaveBeenCalled();
  });
});
it('concurrent push health readers share one backend read and all receive permission results', async () => {
  const { getPushHealthSnapshot } = await import('../pushToken');
  h.user.mockResolvedValue({ data: { user: { id: 'current' } }, error: null }); workerMockForHealth();
  const firstPermission=vi.fn(),secondPermission=vi.fn();
  const first=getPushHealthSnapshot('current',firstPermission),second=getPushHealthSnapshot('current',secondPermission);
  expect(first).toBe(second);await Promise.all([first,second]);expect(h.from).toHaveBeenCalledTimes(1);expect(firstPermission).toHaveBeenCalledWith(true);expect(secondPermission).toHaveBeenCalledWith(true);
  await getPushHealthSnapshot('current');expect(h.from).toHaveBeenCalledTimes(2);
});
function workerMockForHealth() {
  const q={eq:()=>q,abortSignal:()=>q,maybeSingle:async()=>({data:{fcm_token:'current-token',fcm_token_status:'active'},error:null})};
  h.from.mockReturnValue({select:()=>q});
}
it('known-offline push health checks never request the database',async()=>{
  const {getPushHealthSnapshot}=await import('../pushToken');Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
  await expect(getPushHealthSnapshot('current')).rejects.toThrow('Notification registration status unavailable');expect(h.from).not.toHaveBeenCalled();Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
});
