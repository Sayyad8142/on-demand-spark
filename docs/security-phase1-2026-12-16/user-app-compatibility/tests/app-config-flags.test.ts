import { beforeEach, describe, expect, mock, test } from 'bun:test';

let captured: { queryFn: () => Promise<boolean> };
let proxyResult: { data: Record<string, unknown> | null; error: unknown } = { data: {}, error: null };
const realReactQuery = await import('@tanstack/react-query');
mock.module('@tanstack/react-query', () => ({ ...realReactQuery, useQuery: (options: typeof captured) => { captured = options; return { data: undefined }; } }));
const proxy = mock(async () => proxyResult);
mock.module('../src/integrations/supabase/client', () => ({ supabase: { rpc: proxy } }));
const { usePayAfterServiceEnabled } = await import('../src/hooks/useAppConfigFlags');

describe('Pay After Service public config reader', () => {
  beforeEach(() => { proxy.mockClear(); proxyResult = { data: {}, error: null }; });

  test('reads the allowlisted RPC and preserves true coercion', async () => {
    globalThis.fetch = mock(async () => ({ ok: true, json: async () => ({ enable_pay_after_service: 'true', updated_at: '2026-12-16' }) })) as any;
    usePayAfterServiceEnabled();
    await expect(captured.queryFn()).resolves.toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('/rpc/get_public_app_config'), expect.objectContaining({ method: 'POST', body: '{}' }));
    expect(proxy).not.toHaveBeenCalled();
  });
  test('uses the proxied RPC after direct transport failure, never the broad table', async () => {
    globalThis.fetch = mock(async () => { throw new Error('offline'); }) as any;
    proxyResult = { data: { enable_pay_after_service: 1 }, error: null };
    usePayAfterServiceEnabled();
    await expect(captured.queryFn()).resolves.toBe(true);
    expect(proxy).toHaveBeenCalledWith('get_public_app_config');
  });
  test('missing or denied flag stays hidden', async () => {
    globalThis.fetch = mock(async () => ({ ok: false, status: 401, json: async () => ({}) })) as any;
    proxyResult = { data: null, error: { code: '42501' } };
    usePayAfterServiceEnabled();
    await expect(captured.queryFn()).resolves.toBe(false);
  });
});
