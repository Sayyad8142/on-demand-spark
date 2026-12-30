import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const installed = vi.hoisted(() => ({ session: vi.fn(), call: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: installed.session }, rpc: installed.call } }));
import { createOperationalStateReader, parseWorkerOperationalState, readCurrentOperationalWorkerId, isConfirmedOperationalWorkerId, refreshOperationalStateAfterRegistration, readWorkerOperationalState, observeOperationalSession } from '../workerOperationalState';
import { invalidateStartupAccount, setStartupAccount } from '../startupSession';

const workerId = '11111111-1111-4111-8111-111111111111';
const state = (status: string, id: string | null = status === 'current' ? workerId : null) => ({ contract_version: 1, status, worker_id: id, bank_requirement: 'required' });
beforeEach(() => { setStartupAccount('A'); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
afterEach(() => { invalidateStartupAccount(); vi.useRealTimers(); });

describe('installed Admin operational-state adapter', () => {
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
describe('installed operational identity integration', () => {
  it('returns only the exact server operational UUID, not the Auth UUID', async () => {
    const read = vi.fn().mockResolvedValue({ kind: 'confirmed', state: state('current') });
    expect(await readCurrentOperationalWorkerId('A', read)).toBe(workerId);
    expect(read).toHaveBeenCalledWith('A');
  });
  it('fresh registration has no current operational worker', async () => {
    expect(await readCurrentOperationalWorkerId('A', async () => ({ kind: 'confirmed', state: parseWorkerOperationalState(state('fresh_registration_required'))! }))).toBeNull();
  });
  it.each(['reauthentication_required', 'unavailable'])('never converts %s into an unregistered worker', async status => {
    await expect(readCurrentOperationalWorkerId('A', async () => ({ kind: 'confirmed', state: parseWorkerOperationalState(state(status))! }))).rejects.toThrow();
  });
  it.each(['not_installed', 'invalid_response', 'read_failed', 'session_changed'] as const)('does not read a legacy profile on %s', async reason => {
    await expect(readCurrentOperationalWorkerId('A', async () => ({ kind: 'unavailable', reason }))).rejects.toThrow('unavailable');
  });
});

it('only a confirmed current reply can prime identity, and logout expires that evidence', async () => {
  expect(isConfirmedOperationalWorkerId('A', workerId)).toBe(false);
  const read = createOperationalStateReader({ session: async () => ({ user: { id: 'A' }, access_token: 'valid' }), call: async () => ({ data: state('current'), error: null }) });
  await read('A');
  expect(isConfirmedOperationalWorkerId('A', workerId)).toBe(true);
  expect(isConfirmedOperationalWorkerId('B', workerId)).toBe(false);
  expect(isConfirmedOperationalWorkerId('A', 'archived-id')).toBe(false);
  invalidateStartupAccount(); setStartupAccount('A');
  expect(isConfirmedOperationalWorkerId('A', workerId)).toBe(false);
});

describe('registration completion operational cache coherence', () => {
  it('updates the shared operational cache before returning to worker screens', async () => {
    const setQueryData = vi.fn();
    await refreshOperationalStateAfterRegistration('A', { setQueryData }, async () => ({ kind: 'confirmed', state: parseWorkerOperationalState(state('current'))! }));
    expect(setQueryData).toHaveBeenCalledWith(['worker-operational-state', 'A'], state('current'));
  });
  it.each(['fresh_registration_required', 'reauthentication_required', 'unavailable'])('does not finish registration navigation for %s', async status => {
    const setQueryData = vi.fn();
    await expect(refreshOperationalStateAfterRegistration('A', { setQueryData }, async () => ({ kind: 'confirmed', state: parseWorkerOperationalState(state(status))! }))).rejects.toThrow();
    expect(setQueryData).not.toHaveBeenCalled();
  });
});

it('the installed SDK RPC keeps its client receiver when invoking the actual adapter', async () => {
  installed.session.mockResolvedValue({ data: { session: { user: { id: 'A' }, access_token: 'valid' } }, error: null });
  installed.call.mockImplementation(function (this: { auth?: unknown }, name: string) {
    expect(this.auth).toBeDefined(); expect(name).toBe('get_my_worker_operational_state');
    return { abortSignal: async () => ({ data: state('current'), error: null }) };
  });
  expect((await readWorkerOperationalState('A')).kind).toBe('confirmed');
});

it('same-account token replacement invalidates cached current identity without claiming fresh OTP', async () => {
  const read = createOperationalStateReader({ session: async () => ({ user: { id: 'A' }, access_token: 'original' }), call: async () => ({ data: state('current'), error: null }) });
  await read('A'); expect(isConfirmedOperationalWorkerId('A', workerId)).toBe(true);
  observeOperationalSession('A', 'refreshed');
  expect(isConfirmedOperationalWorkerId('A', workerId)).toBe(false);
  expect(isConfirmedOperationalWorkerId('A', 'new-worker')).toBe(false);
});

it('preserves the installed reused-number restriction without copying sensitive fields',()=>{
 expect(parseWorkerOperationalState({...state('reauthentication_required'),registration_restricted:true,phone:'private'})).toEqual({...state('reauthentication_required'),registration_restricted:true});
 expect(parseWorkerOperationalState({...state('current'),registration_restricted:true})).toBeNull();
 expect(parseWorkerOperationalState({...state('reauthentication_required'),registration_restricted:'true'})).toBeNull();
});
