import { afterEach, expect, it, vi } from 'vitest';
import { focusManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { displayRead, DISPLAY_READ_OPTIONS } from '../displayRead';
import { setStartupAccount } from '../startupSession';
import { refreshPayoutReads } from '../payoutRefresh';

afterEach(() => { focusManager.setFocused(undefined); setStartupAccount(undefined); vi.useRealTimers(); vi.restoreAllMocks(); });
it('reconnect retries display reads only in the foreground while local offline validation remains immediate', () => {
  expect(DISPLAY_READ_OPTIONS.networkMode).toBe('always');
  focusManager.setFocused(false); expect(DISPLAY_READ_OPTIONS.refetchOnReconnect()).toBe(false);
  focusManager.setFocused(true); expect(DISPLAY_READ_OPTIONS.refetchOnReconnect()).toBe(true);
});
it('preserves previously confirmed balances when a reader returns null', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = ['payout-v2-status', 'a'];
  setStartupAccount('a');
  await client.fetchQuery({ queryKey: key, queryFn: () => displayRead(async () => ({ paid: 500, unpaid: 200 }), 'a') });
  await expect(client.fetchQuery({ queryKey: key, queryFn: () => displayRead(async () => null, 'a') })).rejects.toThrow('unavailable');
  expect(client.getQueryData(key)).toEqual({ paid: 500, unpaid: 200 });
  expect(client.getQueryState(key)?.status).toBe('error');
  client.clear();
});
it('rejects a late old-account reply and never publishes it to a new account', async () => {
  setStartupAccount('a');
  let finish!: (value: number) => void;
  const read = displayRead(() => new Promise<number>(resolve => { finish = resolve; }), 'a');
  const rejected = expect(read).rejects.toThrow();
  await Promise.resolve();
  setStartupAccount('b'); finish(500);
  await rejected;
});
it('bounds a hung display transport to six seconds', async () => {
  vi.useFakeTimers(); setStartupAccount('a');
  const read = displayRead(() => new Promise<number>(() => {}), 'a');
  const rejected = expect(read).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(6000); await rejected;
});
it('coalesces financial events while an already loaded query is refreshing', async () => {
  const client = new QueryClient();
  const key = ['payout-v2-status', 'a'];
  client.setQueryData(key, { paid: 500 });
  let finish!: (value: { paid: number }) => void;
  const read = vi.fn().mockImplementationOnce(() => new Promise<{ paid: number }>(resolve => { finish = resolve; })).mockResolvedValue({ paid: 700 });
  const observer = new QueryObserver(client, { queryKey: key, queryFn: read, retry: false });
  const unsubscribe = observer.subscribe(() => {});
  const pending = client.fetchQuery({ queryKey: key, queryFn: read });
  await Promise.resolve();
  const events = Promise.all(Array.from({ length: 20 }, () => refreshPayoutReads(client)));
  await Promise.resolve();
  expect(read).toHaveBeenCalledTimes(1);
  finish({ paid: 600 }); await pending; await events;
  expect(read).toHaveBeenCalledTimes(2);
  expect(client.getQueryData(key)).toEqual({ paid: 700 }); unsubscribe(); client.clear();
});
it('background financial events mark verified information stale without fetching until foreground refresh', async () => {
  const client = new QueryClient(); const key = ['payout-v2-status', 'a'];
  client.setQueryData(key, { paid: 500 });
  const read = vi.fn().mockResolvedValue({ paid: 700 });
  const observer = new QueryObserver(client, { queryKey: key, queryFn: read, staleTime: 30_000, retry: false });
  const unsubscribe = observer.subscribe(() => {});
  focusManager.setFocused(false);
  await Promise.all(Array.from({ length: 20 }, () => refreshPayoutReads(client)));
  expect(read).not.toHaveBeenCalled(); expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  expect(client.getQueryData(key)).toEqual({ paid: 500 });
  focusManager.setFocused(true); await refreshPayoutReads(client);
  expect(read).toHaveBeenCalledOnce(); expect(client.getQueryData(key)).toEqual({ paid: 700 });
  unsubscribe(); client.clear();
});