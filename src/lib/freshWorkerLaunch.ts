import { Preferences } from '@capacitor/preferences';
import { ACCOUNT_STORAGE_KEYS } from './accountDataCleanup';

export const FRESH_WORKER_LAUNCH_KEY = 'fresh_worker_browser_launch_v1';
type Store = Pick<Storage, 'length' | 'key' | 'removeItem'>;
type Persistent = {
  get: (key: string) => Promise<string | null>;
  remove: (key: string) => Promise<void>;
  set: (key: string, value: string) => Promise<void>;
};

/** Runs before importing the auth client. Never signs out or mutates a server account. */
export async function resetFreshWorkerLaunch(persistent: Persistent, local: Store, session: Store) {
  if (await persistent.get(FRESH_WORKER_LAUNCH_KEY) === 'ready') return;
  for (const store of [local, session]) {
    const keys = new Set<string>(ACCOUNT_STORAGE_KEYS);
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith('startup_cache_v1:') || /^sb-.*-auth-token(?:-code-verifier)?$/.test(key ?? '')) keys.add(key!);
    }
    keys.forEach(key => store.removeItem(key));
  }
  for (const key of ACCOUNT_STORAGE_KEYS) await persistent.remove(key);
  // Complete cleanup before marking ready; future launches keep the fresh login.
  await persistent.set(FRESH_WORKER_LAUNCH_KEY, 'ready');
}

export function prepareFreshWorkerBrowser() {
  return resetFreshWorkerLaunch({
    get: async key => (await Preferences.get({ key })).value,
    remove: key => Preferences.remove({ key }),
    set: (key, value) => Preferences.set({ key, value }),
  }, localStorage, sessionStorage);
}