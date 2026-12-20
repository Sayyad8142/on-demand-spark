import { z } from 'zod';
/** Proposed read-only contract. Not an installed RPC and never invoked by this candidate. */
export const SMART_PAYOUT_CANDIDATE = import.meta.env.MODE === 'smart-payout-candidate';
export const plans = ['upi_instant', 'upi_daily', 'upi_weekly', 'bank_daily', 'unavailable'] as const;
export const statuses = ['scheduled', 'processing', 'paid', 'held', 'review', 'failed', 'returned', 'manually_settled', 'approval_pending', 'delayed', 'unknown'] as const;
const stamp = z.string().datetime({ offset: true });
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const count = z.number().int().nonnegative().max(1000000);
const booking = z.object({ id: z.string().min(1), completed_at: stamp, earnings_paise: money, plan: z.enum(plans), status: z.enum(statuses), next_processing_at: stamp.nullable() }).strict();
const payment = z.object({ id: z.string().min(1), amount_paise: money, at: stamp, method: z.enum(['upi', 'cashfree_neft', 'manual']), plan: z.enum(plans), status: z.enum(statuses), reference: z.string().max(100).nullable(), booking_ids: z.array(z.string().min(1)).min(1), included_bookings: z.array(z.object({ id: z.string().min(1), amount_paise: money, plan: z.enum(plans) })).optional() }).strict();
export const smartPayoutSchema = z.object({
  contract: z.literal('smart-payout-proposal-v1'), account_key: z.string().min(1), revision: z.string().min(1),
  server_now: stamp, valid_until: stamp, method: z.enum(['upi', 'bank', 'none']), plan: z.enum(plans),
  eligible_completed_bookings: count, instant_opportunities_remaining: count.max(3), bookings_before_weekly: count.max(10),
  bank_status: z.enum(['not_added', 'checking', 'accepted', 'correction']), passbook_status: z.enum(['missing', 'checking', 'accepted', 'correction']),
  bank_daily_eligible: z.boolean(), upi_collection_authorized: z.boolean(), upi_status: z.enum(['inactive', 'checking', 'accepted', 'correction']),
  payment_status: z.enum(statuses), pending_paise: money, processing_paise: money, paid_paise: money, held_paise: money,
  next_processing_at: stamp.nullable(), bookings: z.array(booking), payments: z.array(payment),
  obligations: z.array(z.object({ id: z.string(), plan: z.enum(plans), amount_paise: money, status: z.enum(statuses), eligible: z.boolean(), next_processing_at: stamp.nullable() })).optional(),
  grace: z.object({ approved: z.boolean(), deadline: stamp.nullable() }).optional(),
  worker_action: z.string().nullable().optional(), hold_reason: z.string().nullable().optional(),
  notifications: z.array(z.object({ id: z.string(), key: z.string(), remaining: count.nullable(), at: stamp })).optional(),
  pagination: z.object({ bookings_next: z.string().nullable(), payments_next: z.string().nullable() }).optional(),

}).strict();
export type SmartPayout = z.infer<typeof smartPayoutSchema>;
export type SmartPlan = SmartPayout['plan'];
export type SmartStatus = SmartPayout['payment_status'];
/** Reject unsafe/contradictory replies; NEVER repair or choose a worker's plan locally. */
export function parseSmartPayout(raw: unknown, account: string): SmartPayout {
  const s = smartPayoutSchema.parse(raw);
  if (s.account_key !== account) throw new Error('account_mismatch');
  const n = s.eligible_completed_bookings;
  const upiPlan = s.plan.startsWith('upi_');
  if (upiPlan && (s.method !== 'upi' || s.upi_status !== 'accepted' || s.bank_daily_eligible)) throw new Error('invalid_upi_plan');
  if (s.plan === 'upi_instant' && (n >= 3 || s.instant_opportunities_remaining !== 3 - n || s.bookings_before_weekly !== 7)) throw new Error('invalid_progress');
  if (s.plan === 'upi_daily' && (n < 3 || n >= 10 || s.instant_opportunities_remaining !== 0 || s.bookings_before_weekly !== 10 - n)) throw new Error('invalid_progress');
  if (s.plan === 'upi_weekly' && (n < 10 || s.instant_opportunities_remaining || s.bookings_before_weekly)) throw new Error('invalid_progress');
  if (s.plan === 'bank_daily' && (s.method !== 'bank' || !s.bank_daily_eligible || s.bank_status !== 'accepted' || s.passbook_status !== 'accepted' && !(s.grace?.approved && s.grace.deadline))) throw new Error('bank_not_eligible');
  if (s.bank_daily_eligible && s.plan !== 'bank_daily') throw new Error('bank_plan_mismatch');
  if (Date.parse(s.valid_until) <= Date.parse(s.server_now)) throw new Error('stale_contract');
  if (s.next_processing_at && (!s.obligations && s.payment_status !== 'scheduled' || s.plan === 'unavailable')) throw new Error('invalid_schedule');
  const ids = new Set(s.bookings.map(b => b.id));
  if (ids.size !== s.bookings.length || new Set(s.payments.map(p => p.id)).size !== s.payments.length) throw new Error('duplicate_record');
  const committed = new Set<string>();
  for (const p of s.payments) {
    if (new Set(p.booking_ids).size !== p.booking_ids.length) throw new Error('duplicate_earning');
    const members = p.included_bookings ?? p.booking_ids.map(id => { const b = s.bookings.find(b => b.id === id); if (!b) throw new Error('missing_earning'); return { id, amount_paise: b.earnings_paise, plan: b.plan }; });
    if (members.length !== p.booking_ids.length || new Set(members.map(m => m.id)).size !== members.length || members.some(m => !p.booking_ids.includes(m.id))) throw new Error('membership_mismatch');
    let amount = 0;
    for (const m of members) {
      const b = s.bookings.find(b => b.id === m.id);
      if (b && (b.earnings_paise !== m.amount_paise || b.plan !== m.plan)) throw new Error('membership_mismatch');
      if (!['failed','returned'].includes(p.status)) { if (committed.has(m.id)) throw new Error('duplicate_or_missing_earning'); committed.add(m.id); }
      amount += m.amount_paise;
      if (!Number.isSafeInteger(amount)) throw new Error('amount_overflow');
    }
    if (amount !== p.amount_paise) throw new Error('payment_does_not_reconcile');
    if ((p.status === 'manually_settled') !== (p.method === 'manual')) throw new Error('manual_mismatch');
  }
  return s;
}
/** Monotonic elapsed time only, anchored to a fresh server response. */
export function processingRemaining(s: SmartPayout, elapsedMs: number): { kind: 'status' | 'refresh' | 'countdown'; ms?: number } {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return { kind: 'refresh' };
  const now = Date.parse(s.server_now) + elapsedMs;
  if (now >= Date.parse(s.valid_until)) return { kind: 'refresh' };
  const next = earliestSettlement(s);
  if (!next) return { kind: 'status' };
  const ms = Date.parse(next) - now;
  return ms <= 0 ? { kind: 'refresh' } : { kind: 'countdown', ms };
}
export function progressSegments(s: SmartPayout) { return Array.from({ length: 10 }, (_, i) => ({ stage: i < 3 ? 'instant' : 'daily', filled: i < s.eligible_completed_bookings })); }

/** Syntax only; cannot verify UPI ownership, activity, registration or payout eligibility. */
export function validUpiSyntax(value: string) { return value.length <= 128 && /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(value); }

/** Sort confirmed server obligations only; never derive a due date from a stage or calendar. */
export function earliestSettlement(s: SmartPayout): string | null {
  if (!s.obligations) return s.payment_status === 'scheduled' ? s.next_processing_at : null;
  const due = s.obligations.filter(o => o.eligible && o.status === 'scheduled' && o.next_processing_at).map(o => o.next_processing_at!);
  return due.sort((a,b) => Date.parse(a)-Date.parse(b))[0] ?? null;
}
export function graceRemaining(s: SmartPayout, elapsedMs: number): number | null {
  if (!s.grace?.approved || !s.grace.deadline || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  return Math.max(0, Date.parse(s.grace.deadline) - Date.parse(s.server_now) - elapsedMs);
}
