import { describe, expect, it, mock } from 'bun:test';
import { fetchOwnFlatSize } from '../src/lib/flatSizeClient';

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

describe('Firebase-verified own flat size transport', () => {
  it('sends no customer or flat ID and returns only the verified own size', async () => {
    const fetcher = mock(async () => response(200, { flat_size: '2BHK' }));
    const result = await fetchOwnFlatSize(undefined, { getToken: async () => 'verified-token', fetcher: fetcher as any, hosts: ['https://functions.example'] });
    expect(result).toBe('2BHK');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://functions.example/functions/v1/get-my-flat-size');
    expect(init.body).toBe('{}');
    expect(init.body).not.toContain('flat');
    expect((init.headers as any)['x-firebase-token']).toBe('verified-token');
  });
  it('preserves a confirmed missing size as null', async () => {
    const result = await fetchOwnFlatSize(undefined, { getToken: async () => 'token', fetcher: (async () => response(200, { flat_size: null })) as any, hosts: ['https://functions.example'] });
    expect(result).toBeNull();
  });
  it('refreshes an expired Firebase token once without changing the request shape', async () => {
    const fetcher = mock(async () => response(401, { error: 'expired' }));
    const getToken = mock(async (force?: boolean) => force ? 'fresh' : 'old');
    await expect(fetchOwnFlatSize(undefined, { getToken, fetcher: fetcher as any, hosts: ['https://functions.example'] })).rejects.toThrow('HTTP 401');
    expect(getToken).toHaveBeenCalledWith(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('tries the second function host after a transport or malformed-response failure', async () => {
    const fetcher = mock(async (url: string) => url.includes('primary') ? response(200, { unexpected: true }) : response(200, { flat_size: '3BHK' }));
    const result = await fetchOwnFlatSize(undefined, { getToken: async () => 'token', fetcher: fetcher as any, hosts: ['https://primary.example', 'https://fallback.example'] });
    expect(result).toBe('3BHK');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('requires Firebase authentication and never silently accepts another identity', async () => {
    const fetcher = mock(async () => response(200, { flat_size: '4BHK' }));
    await expect(fetchOwnFlatSize(undefined, { getToken: async () => null, fetcher: fetcher as any, hosts: ['https://functions.example'] })).rejects.toThrow('Not authenticated');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
