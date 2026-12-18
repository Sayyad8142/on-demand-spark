import { describe, expect, it, vi } from 'vitest';
import { practiceEligibilityReason, preparePracticeSend, type PracticeEligibility, type PracticeSenderAdapters } from '../../../docs/test-booking-training-2026-11-11/sender/staged/send-practice-notification/senderCore';
import { workerApproved } from '../workerApproval';

const NOW = Date.parse('2026-12-18T12:00:00.000Z');
const ID = 'practice-12345678-1234-4123-8123-123456789abc';
const SHA = 'a'.repeat(64);
const request = { practice_id: ID, expires_at: NOW + 60000, device_token_sha256: SHA };
const eligible = (over: Partial<PracticeEligibility> = {}): PracticeEligibility => ({
  approvalStatus: 'approved', requiresApproval: true, isActive: true, isBlocked: false,
  blockedUntil: null, deletedAt: null, ...over,
});

function adapters(over: Partial<PracticeSenderAdapters> = {}): PracticeSenderAdapters {
  return {
    enabled: true, now: () => NOW,
    authenticate: vi.fn(async () => ({ userId: 'own-user' })),
    eligibility: vi.fn(async () => eligible()),
    ownDevice: vi.fn(async () => ({ token: 'own-device', tokenSha256: SHA, status: 'active', platform: 'android' })),
    idle: vi.fn(async () => true),
    claim: vi.fn(async () => 'new' as const),
    record: vi.fn(async () => undefined),
    send: vi.fn(async () => ({ ok: true, status: 200, body: '', messageId: 'projects/test/messages/1' })),
    ...over,
  };
}

describe('practice account eligibility (offline fixtures)', () => {
  it('allows approved workers and the existing legacy exemption', () => {
    expect(practiceEligibilityReason(eligible(), NOW)).toBeNull();
    expect(practiceEligibilityReason(eligible({ approvalStatus: 'pending_approval', requiresApproval: false }), NOW)).toBeNull();
    expect(practiceEligibilityReason(eligible({ approvalStatus: null, requiresApproval: false }), NOW)).toBeNull();
  });

  it.each([
    [{ approvalStatus: 'pending_approval', requiresApproval: true }, 'approval_pending'],
    [{ approvalStatus: null, requiresApproval: true }, 'approval_pending'],
    [{ approvalStatus: 'rejected', requiresApproval: false }, 'approval_rejected'],
    [{ approvalStatus: 'suspended', requiresApproval: false }, 'account_suspended'],
    [{ isBlocked: true }, 'account_blocked'],
    [{ blockedUntil: '2026-12-18T12:00:01.000Z' }, 'account_blocked'],
    [{ isActive: false }, 'account_inactive'],
    [{ deletedAt: '2026-12-18T11:00:00.000Z' }, 'account_unavailable'],
    [{ isActive: null }, 'account_unavailable'],
    [{ isBlocked: null }, 'account_unavailable'],
    [{ blockedUntil: 'not-a-date' }, 'account_unavailable'],
    [{ deletedAt: undefined }, 'account_unavailable'],
  ] as const)('refuses unsafe or unknown account state %#', (over, reason) => {
    expect(practiceEligibilityReason(eligible(over), NOW)).toBe(reason);
  });

  it('allows an expired timed block only when the separate blocking flag is false', () => {
    expect(practiceEligibilityReason(eligible({ blockedUntil: '2026-12-18T11:59:59.000Z' }), NOW)).toBeNull();
    expect(practiceEligibilityReason(eligible({ isBlocked: true, blockedUntil: '2026-12-18T11:59:59.000Z' }), NOW)).toBe('account_blocked');
  });

  it.each([
    ['approved', true], ['approved', false], ['pending_approval', true], ['pending_approval', false],
    ['rejected', true], ['rejected', false], ['suspended', true], ['suspended', false],
  ] as const)('matches the existing approval policy for %s / requires=%s', (approvalStatus, requiresApproval) => {
    const allowed = practiceEligibilityReason(eligible({ approvalStatus, requiresApproval }), NOW) === null;
    expect(allowed).toBe(workerApproved({ approval_status: approvalStatus, availability_requires_approval: requiresApproval }));
  });
});

describe('sender eligibility enforcement', () => {
  it.each([
    [{ approvalStatus: 'pending_approval', requiresApproval: true }, 'approval_pending'],
    [{ approvalStatus: 'rejected', requiresApproval: false }, 'approval_rejected'],
    [{ approvalStatus: 'suspended', requiresApproval: false }, 'account_suspended'],
    [{ isBlocked: true }, 'account_blocked'],
    [{ isActive: false }, 'account_inactive'],
    [{ deletedAt: '2026-12-18T11:00:00.000Z' }, 'account_unavailable'],
  ] as const)('refuses before device lookup, attempt claim or Firebase %#', async (over, reason) => {
    const a = adapters({ eligibility: vi.fn(async () => eligible(over)) });
    expect(await preparePracticeSend(request, a)).toEqual({ status: 403, body: { sent: false, reason } });
    expect(a.ownDevice).not.toHaveBeenCalled();
    expect(a.claim).not.toHaveBeenCalled();
    expect(a.send).not.toHaveBeenCalled();
  });

  it('fails closed when eligibility is missing or unreadable, without claiming an attempt', async () => {
    for (const eligibility of [vi.fn(async () => null), vi.fn(async () => { throw new Error('read failed'); })]) {
      const a = adapters({ eligibility });
      expect((await preparePracticeSend(request, a)).body.reason).toBe('eligibility_unavailable');
      expect(a.claim).not.toHaveBeenCalled();
      expect(a.send).not.toHaveBeenCalled();
    }
  });

  it.each([
    [eligible({ approvalStatus: 'suspended' }), 'account_suspended'],
    [null, 'eligibility_unavailable'],
  ] as const)('rechecks a changed account after claiming and records failure without sending', async (second, reason) => {
    const a = adapters({ eligibility: vi.fn().mockResolvedValueOnce(eligible()).mockResolvedValueOnce(second) });
    expect((await preparePracticeSend(request, a)).body.reason).toBe(reason);
    expect(a.eligibility).toHaveBeenCalledTimes(2);
    expect(a.claim).toHaveBeenCalledOnce();
    expect(a.record).toHaveBeenCalledWith('own-user', ID, 'failed');
    expect(a.send).not.toHaveBeenCalled();
  });

  it.each([
    eligible(),
    eligible({ approvalStatus: 'pending_approval', requiresApproval: false }),
  ])('allows eligible and legacy workers through the complete own-device flow', async account => {
    const a = adapters({ eligibility: vi.fn(async () => account) });
    expect(await preparePracticeSend(request, a)).toEqual({ status: 200, body: { sent: true, practice_id: ID } });
    expect(a.eligibility).toHaveBeenCalledTimes(2);
    const eligibilityOrder = (a.eligibility as ReturnType<typeof vi.fn>).mock.invocationCallOrder;
    const claimOrder = (a.claim as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    const sendOrder = (a.send as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    expect(eligibilityOrder[0]).toBeLessThan(claimOrder);
    expect(eligibilityOrder[1]).toBeGreaterThan(claimOrder);
    expect(eligibilityOrder[1]).toBeLessThan(sendOrder);
  });
});
