import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: vi.fn() }, rpc: vi.fn() } }));
import { createOperationalStateReader, parseWorkerOperationalState } from '../workerOperationalState';
import { invalidateStartupAccount, setStartupAccount } from '../startupSession';

const workerId = '11111111-1111-4111-8111-111111111111';
const state = (status: string, id: string | null = status === 'current' ? workerId : null) => ({ contract_version: 1, status, worker_id: id, bank_requirement: 'required' });
beforeEach(() => { setStartupAccount('A'); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
afterEach(() => { invalidateStartupAccount(); vi.useRealTimers(); });

describe('dormant Admin operational-state adapter', () => {
  it.each(['current', 'fresh_registration_required', 'reauthentication_required', 'unavailable'])('accepts the exact %s contract without inventing bank verification', status => {
    expect(parseWorkerOperationalState(state(status))).toEqual(state(status));
  });
  it.each([null, [], {}, state('archived'), state('current', null), state('current', 'bad'), state('reauthentication_required', workerId), { ...state('current'), contract_version: 2 }, { ...state('current'), bank_requirement: 'optional' }])('rejects invalid, historical or ambiguous replies: %j', value => {
    expect(parseWorkerOperationalState(value)).toBeNull();
  });
  it('does not copy private fields or infer fresh OTP from a server status', () => {
    expect(parseWorkerOperationalState({ ...state('fresh_registration_required'), phone: 'private', bank_account_number: 'private', iat: Date.now() })).toEqual(state('fresh_registration_required'));
    expect(parseWorkerOperationalState({ ...state('current'), status: { toString: () => 'current' } })).toBeNull();
  });
  const fixture = () => {
    const session = vi.fn().mockResolvedValue({ user: { id: 'A' }, access_token: 'original' });
    const call = vi.fn().mockResolvedValue({ data: state('current'), error: null });
    return { session, call, read: createOperationalStateReader({ session, call }) };
  };
  it('shares simultaneous reads but does not retain successful identities', async () => {
    const f = fixture();
    const answers = await Promise.all([f.read('A'), f.read('A'), f.read('A')]);
    expect(answers.every(a => a.kind === 'confirmed')).toBe(true);
    expect(f.call).toHaveBeenCalledOnce();
    await f.read('A'); expect(f.call).toHaveBeenCalledTimes(2);
    expect(f.call.mock.calls[0]).toHaveLength(1); expect(f.call.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
  });
  it('distinguishes missing installation from archive status, with no fallback calls', async () => {
    const f = fixture(); f.call.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'not_installed' });
    expect(f.call).toHaveBeenCalledOnce();
  });
  it('never makes an offline request or returns an archived/unregistered interpretation', async () => {
    const f = fixture(); Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'read_failed' });
    expect(f.session).not.toHaveBeenCalled(); expect(f.call).not.toHaveBeenCalled();
  });
  it('recovers after an outage without retained negative identity', async () => {
    const f = fixture(); f.call.mockRejectedValueOnce(new Error('timeout'));
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'read_failed' });
    expect(await f.read('A')).toEqual({ kind: 'confirmed', state: state('current') });
  });
  it('refuses a refreshed old token rather than claiming fresh OTP', async () => {
    const f = fixture(); f.session.mockResolvedValueOnce({ user: { id: 'A' }, access_token: 'original' }).mockResolvedValue({ user: { id: 'A' }, access_token: 'refreshed' });
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'session_changed' });
  });
  it('discards an old read after logout and same-account login', async () => {
    const f = fixture(); f.call.mockImplementation(async () => { invalidateStartupAccount(); setStartupAccount('A'); return { data: state('current'), error: null }; });
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'read_failed' });
  });
  it('does not read for another account or manipulate shared authentication', async () => {
    const f = fixture(); f.session.mockResolvedValue({ user: { id: 'Admin' }, access_token: 'admin-session' });
    expect(await f.read('A')).toEqual({ kind: 'unavailable', reason: 'session_changed' });
    expect(f.call).not.toHaveBeenCalled();
  });
  it('bounds a stalled request and sends no automatic retry', async () => {
    vi.useFakeTimers(); const f = fixture(); f.call.mockReturnValue(new Promise(() => {}));
    const result = f.read('A'); await vi.advanceTimersByTimeAsync(6_001);
    expect(await result).toEqual({ kind: 'unavailable', reason: 'read_failed' }); expect(f.call).toHaveBeenCalledOnce();
  });
});