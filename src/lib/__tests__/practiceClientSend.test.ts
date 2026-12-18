import { beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, invoke } = vi.hoisted(() => ({ plugin: { prepare: vi.fn(), getState: vi.fn(), cancel: vi.fn(async () => undefined) }, invoke: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' }, registerPlugin: () => plugin }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
vi.mock('@supabase/supabase-js', () => ({ FunctionsHttpError: class FunctionsHttpError extends Error { context: { text: () => Promise<string> }; constructor(body: string) { super('x'); this.context = { text: async () => body }; } } }));

import { FunctionsHttpError } from '@supabase/supabase-js';
import { PRACTICE_PUSH_ENABLED, practiceFailureFromServer, practiceFailureFromNative, sendPracticePush, shouldRestorePractice } from '../practiceNotification';
import { newPractice, practiceTransition } from '../practiceBooking';

const ID = 'practice-12345678-1234-4123-8123-123456789abc';
const SHA = 'c'.repeat(64);
const input = { id: ID, expiresAt: Date.now() + 60000, userId: 'user-1', tokenStatus: 'active' };
beforeEach(() => { plugin.prepare.mockReset(); plugin.cancel.mockClear(); invoke.mockReset(); });

describe('practice push client (mocked phone and server)', () => {
  it('the release candidate uses the authenticated own-device path without a login/build key', async () => {
    expect(PRACTICE_PUSH_ENABLED).toBe(true);
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: { sent: true, practice_id: ID }, error: null });
    expect(await sendPracticePush(input)).toEqual({ sent: true });
    expect(plugin.prepare).toHaveBeenCalledOnce(); expect(invoke).toHaveBeenCalledOnce();
  });
  it('sends only id, expiry and this phone\'s fingerprint — no worker id or token', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: { sent: true, practice_id: ID }, error: null });
    expect(await sendPracticePush(input, true)).toEqual({ sent: true });
    expect(plugin.prepare).toHaveBeenCalledWith({ id: ID, expiresAt: input.expiresAt, userId: 'user-1' });
    expect(invoke).toHaveBeenCalledWith('send-practice-notification', { body: { practice_id: ID, expires_at: input.expiresAt, device_token_sha256: SHA } });
  });
  it('requires a login and a phone-bound session', async () => {
    expect(await sendPracticePush({ ...input, userId: null }, true)).toEqual({ sent: false, reason: 'login_required' });
    plugin.prepare.mockResolvedValue({ ready: false, reason: 'account_mismatch' });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'account_mismatch' });
    plugin.prepare.mockResolvedValue({ ready: false, reason: 'busy' });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'busy' });
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: 'not-a-hash' });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'setup' });
    expect(invoke).not.toHaveBeenCalled();
  });
  it('shows the server reason; an uncertain send keeps the phone ready to match receipt', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: null, error: new (FunctionsHttpError as unknown as new (b: string) => Error)(JSON.stringify({ sent: false, reason: 'device_mismatch' })) });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'device_mismatch' });
    expect(plugin.cancel).toHaveBeenCalledTimes(1);
    plugin.cancel.mockClear();
    invoke.mockResolvedValue({ data: null, error: new (FunctionsHttpError as unknown as new (b: string) => Error)(JSON.stringify({ sent: false, reason: 'delivery_unknown' })) });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'delivery_unknown' });
    expect(plugin.cancel).not.toHaveBeenCalled();
  });
  it('a reply for a different practice id is not success', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: { sent: true, practice_id: 'practice-other' }, error: null });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'delivery_unknown' });
  });
  it('a transport exception keeps receipt matching alive and never claims failure', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockRejectedValue(new Error('connection interrupted'));
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'delivery_unknown' });
    expect(plugin.cancel).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('an unconfirmed transport response keeps the session ready for late receipt', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: null, error: new Error('failed to fetch') });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'delivery_unknown' });
    expect(plugin.cancel).not.toHaveBeenCalled();
  });
  it('denied phone permission prevents any sender call', async () => {
    plugin.prepare.mockResolvedValue({ ready: false, reason: 'permission' });
    expect(await sendPracticePush(input, true)).toEqual({ sent: false, reason: 'permission' });
    expect(invoke).not.toHaveBeenCalled();
  });
  it.each(['invalid_session', 'channel_missing', 'setup', 'unknown', undefined])('never labels native %s as permission denial', async reason => {
    plugin.prepare.mockResolvedValue({ ready: false, reason });
    expect(await sendPracticePush(input)).toEqual({ sent: false, reason: 'setup' });
    expect(invoke).not.toHaveBeenCalled();
  });
  it.each(['post_notifications_denied', 'app_notifications_disabled', 'channel_blocked'])('only explicit OS denial %s offers permission recovery', reason => {
    expect(practiceFailureFromNative(reason)).toBe('permission');
  });
  it('does not reject a fresh phone token because the previous React status is stale', async () => {
    plugin.prepare.mockResolvedValue({ ready: true, tokenSha256: SHA });
    invoke.mockResolvedValue({ data: { sent: true, practice_id: ID }, error: null });
    expect(await sendPracticePush({ ...input, tokenStatus: null })).toEqual({ sent: true });
    expect(invoke).toHaveBeenCalledOnce();
  });
  it('native Firebase or bridge exceptions report incomplete setup, not denied permission', async () => {
    plugin.prepare.mockRejectedValue(new Error('native service unavailable'));
    expect(await sendPracticePush(input)).toEqual({ sent: false, reason: 'setup' });
    expect(invoke).not.toHaveBeenCalled();
  });
  it('provider failure is service unavailability, not permission denial', () => {
    expect(practiceFailureFromServer('provider_failed')).toBe('service_unavailable');
    expect(practiceFailureFromServer('validated_only')).toBe('approval');
  });
  it('offline never calls native preparation or the sender', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false);
    expect(await sendPracticePush(input)).toEqual({ sent: false, reason: 'offline' });
    expect(plugin.prepare).not.toHaveBeenCalled(); expect(invoke).not.toHaveBeenCalled();
  });
  it('maps every server refusal to a worker message', () => {
    expect(practiceFailureFromServer('real_work_active')).toBe('busy');
    expect(practiceFailureFromServer('already_attempted')).toBe('attempt_in_progress');
    expect(practiceFailureFromServer('device_changed')).toBe('device_mismatch');
    expect(practiceFailureFromServer('approval_required')).toBe('approval');
    for (const reason of ['approval_pending', 'approval_rejected', 'account_suspended', 'account_blocked', 'account_inactive', 'account_unavailable', 'eligibility_unavailable'] as const) {
      expect(practiceFailureFromServer(reason)).toBe(reason);
    }
    expect(practiceFailureFromServer('something new')).toBe('sendError');
  });
});

describe('restoring a practice accepted on the phone alert', () => {
  const now = 1794391800000;
  it('only for the same login, an accepted practice, within 10 minutes', () => {
    const st = { id: ID, received: true, overlay: true, outcome: 'accepted', userId: 'user-1', acceptedAt: now - 1000 };
    expect(shouldRestorePractice(st, 'user-1', now)).toBe(true);
    expect(shouldRestorePractice(st, 'user-2', now)).toBe(false);
    expect(shouldRestorePractice({ ...st, outcome: 'rejected' }, 'user-1', now)).toBe(false);
    expect(shouldRestorePractice({ ...st, acceptedAt: now - 11 * 60000 }, 'user-1', now)).toBe(false);
    expect(shouldRestorePractice({ ...st, id: 'booking-123' }, 'user-1', now)).toBe(false);
    expect(shouldRestorePractice(st, null, now)).toBe(false);
  });
  it('continues at Accepted with device evidence; never from a running practice', () => {
    const s = practiceTransition(newPractice('practice-new', now), { type: 'restore', id: ID, received: true, overlay: false, now });
    expect(s.id).toBe(ID); expect(s.step).toBe('accepted');
    expect(s.checks).toMatchObject({ sent: 'passed', received: 'passed', overlay: 'not_verified', accepted: 'passed', startOtp: 'not_verified' });
    const running = { ...newPractice('practice-x', now), step: 'in_progress' as const };
    expect(practiceTransition(running, { type: 'restore', id: ID, received: true, overlay: true, now })).toBe(running);
    const blocked = { ...newPractice('practice-x', now), step: 'blocked' as const };
    expect(practiceTransition(blocked, { type: 'restore', id: ID, received: true, overlay: true, now })).toBe(blocked);
  });
});
