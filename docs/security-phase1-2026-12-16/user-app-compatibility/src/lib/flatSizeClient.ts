import { DIRECT_SUPABASE_URL, LOVABLE_CLOUD_FUNCTIONS_URL, PRODUCTION_ANON_KEY } from '@/lib/constants';
import { getFirebaseIdToken } from '@/lib/firebase';

const HOSTS = [LOVABLE_CLOUD_FUNCTIONS_URL, DIRECT_SUPABASE_URL] as const;

type Dependencies = {
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
  fetcher: typeof fetch;
  hosts: readonly string[];
};

const defaultDependencies: Dependencies = {
  getToken: getFirebaseIdToken,
  fetcher: globalThis.fetch.bind(globalThis),
  hosts: HOSTS,
};

/** Reads only the verified Firebase customer's own Admin-managed flat size. */
export async function fetchOwnFlatSize(
  signal?: AbortSignal,
  dependencies: Dependencies = defaultDependencies,
): Promise<string | null> {
  let token = await dependencies.getToken(false);
  if (!token) throw new Error('Not authenticated');
  let lastStatus = 'unknown error';

  for (const host of dependencies.hosts) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await dependencies.fetcher(`${host}/functions/v1/get-my-flat-size`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: PRODUCTION_ANON_KEY,
            Authorization: `Bearer ${PRODUCTION_ANON_KEY}`,
            'x-firebase-token': token,
          },
          body: '{}',
          signal,
        });
        const data = await response.json().catch(() => null) as { flat_size?: unknown } | null;
        if (response.ok && data && (typeof data.flat_size === 'string' || data.flat_size === null)) {
          return data.flat_size;
        }
        lastStatus = `HTTP ${response.status}`;
        if ((response.status === 401 || response.status === 403) && attempt === 0) {
          token = await dependencies.getToken(true);
          if (!token) throw new Error('Not authenticated');
          continue;
        }
      } catch (error) {
        if (signal?.aborted) throw error;
        lastStatus = error instanceof Error ? error.message : 'transport error';
      }
      break;
    }
  }
  throw new Error(`Own flat size unavailable: ${lastStatus}`);
}
