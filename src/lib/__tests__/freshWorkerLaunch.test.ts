import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRESH_WORKER_LAUNCH_KEY, resetFreshWorkerLaunch } from '../freshWorkerLaunch';

describe('fresh Worker launch boundary', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  const fixture = () => {
    const values = new Map([['didi-worker-session', 'old'], ['worker_language', 'te']]);
    return { values, persistent: {
      get: vi.fn(async (key: string) => values.get(key) ?? null),
      remove: vi.fn(async (key: string) => { values.delete(key); }),
      set: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
    } };
  };
  it('removes old login and every account display cache while preserving language', async () => {
    const f = fixture();
    for (const store of [localStorage, sessionStorage]) {
      store.setItem('didi-worker-session', 'old');
      store.setItem('startup_cache_v1:worker-id:old-user', 'old-worker');
      store.setItem('sb-other-auth-token', 'old');
      store.setItem('sb-other-auth-token-code-verifier', 'old');
      store.setItem('worker_language', 'hi');
    }
    await resetFreshWorkerLaunch(f.persistent, localStorage, sessionStorage);
    for (const store of [localStorage, sessionStorage]) {
      expect(store.getItem('didi-worker-session')).toBeNull();
      expect(store.getItem('startup_cache_v1:worker-id:old-user')).toBeNull();
      expect(store.getItem('sb-other-auth-token')).toBeNull();
      expect(store.getItem('sb-other-auth-token-code-verifier')).toBeNull();
      expect(store.getItem('worker_language')).toBe('hi');
    }
    expect(f.values.has('didi-worker-session')).toBe(false);
    expect(f.values.get('worker_language')).toBe('te');
    expect(f.values.get(FRESH_WORKER_LAUNCH_KEY)).toBe('ready');
  });
  it('keeps a newly authenticated session and current cache on subsequent launches', async () => {
    const f = fixture();
    await resetFreshWorkerLaunch(f.persistent, localStorage, sessionStorage);
    localStorage.setItem('didi-worker-session', 'new');
    localStorage.setItem('startup_cache_v1:worker-id:new-user', 'new-worker');
    f.values.set('didi-worker-session', 'new');
    await resetFreshWorkerLaunch(f.persistent, localStorage, sessionStorage);
    expect(localStorage.getItem('didi-worker-session')).toBe('new');
    expect(localStorage.getItem('startup_cache_v1:worker-id:new-user')).toBe('new-worker');
    expect(f.values.get('didi-worker-session')).toBe('new');
    expect(f.persistent.set).toHaveBeenCalledOnce();
  });
  it('does not mark a failed cleanup complete and retries it next time', async () => {
    const f = fixture();
    f.persistent.remove.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(resetFreshWorkerLaunch(f.persistent, localStorage, sessionStorage)).rejects.toThrow('storage unavailable');
    expect(f.values.has(FRESH_WORKER_LAUNCH_KEY)).toBe(false);
    await resetFreshWorkerLaunch(f.persistent, localStorage, sessionStorage);
    expect(f.values.has('didi-worker-session')).toBe(false);
    expect(f.values.get(FRESH_WORKER_LAUNCH_KEY)).toBe('ready');
  });
});