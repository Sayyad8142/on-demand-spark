import { describe, expect, mock, test } from 'bun:test';

type Options = { queryKey: unknown[]; enabled: boolean; queryFn: (context: { signal: AbortSignal }) => Promise<unknown[]> };
let captured: Options;
let response: { data: unknown[] | null; error: unknown } = { data: [], error: null };
const calls: unknown[][] = [];
let failed = false;
const realReactQuery = await import('@tanstack/react-query');
mock.module('@tanstack/react-query', () => ({ ...realReactQuery, useQuery: (options: Options) => {
  captured = options;
  return { data: [{ id: 'old-choice' }], isError: failed, isLoading: false, refetch: () => options.queryFn({ signal: new AbortController().signal }) };
} }));
mock.module('../src/integrations/supabase/client', () => ({ supabase: {
  rpc: (name: string, args: Record<string, unknown>) => {
    calls.push(['rpc', name, args]);
    return { abortSignal: async (signal: AbortSignal) => { calls.push(['signal', signal]); return response; } };
  },
  from: (table: string) => {
    calls.push(['from', table]);
    const chain = {
      select: () => chain,
      eq: (key: string, value: unknown) => { calls.push(['eq', key, value]); return chain; },
      order: () => chain,
      abortSignal: async (signal: AbortSignal) => { calls.push(['signal', signal]); return { data: [], error: null }; },
    };
    return chain;
  },
} }));
const { useFlats } = await import('../src/hooks/useFlats');
const { useBuildings } = await import('../src/hooks/useBuildings');
const context = () => ({ signal: new AbortController().signal });

describe('Minimal managed address RPC', () => {
  test('PHF and villas require community and a null building', async () => {
    calls.length = 0;
    useFlats(null, 'community-a', true);
    expect(captured.enabled).toBe(true);
    await captured.queryFn(context());
    expect(calls).toContainEqual(['rpc', 'get_community_flats', { _community_id: 'community-a', _building_id: null }]);
  });
  test('ordinary apartments scope by both community and building', async () => {
    calls.length = 0;
    useFlats('tower-a', 'community-a');
    await captured.queryFn(context());
    expect(calls).toContainEqual(['rpc', 'get_community_flats', { _community_id: 'community-a', _building_id: 'tower-a' }]);
  });
  test('changing community or building never shares the previous selection cache', () => {
    useFlats('tower-a', 'community-a'); const first = captured.queryKey;
    useFlats('tower-b', 'community-a'); expect(captured.queryKey).not.toEqual(first);
    useFlats('tower-a', 'community-b'); expect(captured.queryKey).not.toEqual(first);
    useBuildings('community-a'); const buildings = captured.queryKey;
    useBuildings('community-b'); expect(captured.queryKey).not.toEqual(buildings);
  });
  test('missing building cannot fetch flats even through manual refresh', async () => {
    calls.length = 0;
    const result = useFlats(null, 'community-a');
    expect(captured.enabled).toBe(false);
    expect(result.flats).toEqual([]);
    expect(await captured.queryFn(context())).toEqual([]);
    expect(calls).toEqual([]);
  });
  test('denied reads reject and hide previously loaded choices without a legacy-table fallback', async () => {
    response = { data: null, error: { code: '42501' } };
    failed = true;
    try {
      const result = useFlats(null, 'community-a', true);
      expect(result.flats).toEqual([]);
      expect(result.error).toBe('Failed to load flats');
      await expect(captured.queryFn(context())).rejects.toThrow('Failed to load flats');
      expect(calls.some(call => call[0] === 'from' && call[1] === 'flats')).toBe(false);
    } finally { response = { data: [], error: null }; failed = false; }
  });
  test('building reads stay scoped and pass the cancellation signal', async () => {
    calls.length = 0;
    useBuildings('community-b');
    const c = context();
    await captured.queryFn(c);
    expect(calls).toContainEqual(['eq', 'community_id', 'community-b']);
    expect(calls).toContainEqual(['signal', c.signal]);
  });
});
