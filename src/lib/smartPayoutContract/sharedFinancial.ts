import { z } from 'zod-smart-payout';

// Shared isolated contract. This module never calls a provider or a production RPC.
export const financialPlan = z.enum(['upi_instant', 'upi_daily', 'upi_weekly', 'bank_daily', 'unavailable']);
const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const stamp = z.string().datetime({ offset: true });
const id = z.string().uuid();
export const financialState = z.enum(['pending', 'processing', 'paid', 'held', 'returned', 'manually_settled', 'reconciliation_pending']);
const page = z.object({ next_cursor: z.string().nullable(), total_records: money }).strict();
const member = z.object({ booking_id: id, obligation_id: id, amount_paise: money, active: z.boolean() }).strict();
export const sharedFinancialSchema = z.object({
  contract: z.literal('smart-payout-worker-v2'), policy_version: z.literal('smart_booking_v2'),
  account_key: z.string().min(32).max(128), revision: z.string().min(1).max(128), server_now: stamp, valid_until: stamp,
  feature_authorized: z.boolean(), upi_collection_authorized: z.boolean(), upi_execution_authorized: z.boolean(),
  methods: z.array(z.object({ method: z.enum(['upi', 'bank']), status: z.enum(['checking', 'accepted', 'correction']), masked_details: z.string().max(100) }).strict()),
  method: z.enum(['upi', 'bank', 'none']), plan: financialPlan,
  history_certified: z.boolean(), eligible_completed_bookings: money.nullable(),
  instant_opportunities_remaining: money.max(3).nullable(), bookings_before_weekly: money.max(10).nullable(), actual_successful_payout_count: money,
  bank_status: z.enum(['not_added', 'checking', 'accepted', 'correction']), passbook_status: z.enum(['missing', 'checking', 'accepted', 'correction']), bank_daily_eligible: z.boolean(),
  payment_status: financialState,
  summary: z.object({ pending_paise: money, processing_paise: money, paid_paise: money, held_paise: money, returned_paise: money, manually_settled_paise: money, reconciliation_pending_paise: money, recorded_total_paise: money }).strict(),
  next_processing_at: stamp.nullable(), approved_retry_at: stamp.nullable(),
  action_code: z.enum(['none', 'add_payment_method', 'complete_bank_review', 'contact_support', 'refresh']),
  reason_code: z.enum(['none', 'not_enrolled', 'history_reconciliation', 'payment_details_required', 'bank_review', 'execution_not_authorized', 'original_outcome_unknown', 'limit_review', 'owner_settled', 'provider_approval_pending']),
  bookings: z.array(z.object({ id, obligation_id: id, ordinal: money.min(1), completed_at: stamp, earnings_paise: money, plan: financialPlan, settlement_route: financialPlan, status: financialState, next_processing_at: stamp.nullable(), approved_retry_at: stamp.nullable() }).strict()),
  payments: z.array(z.object({ id, amount_paise: money, at: stamp, method: z.enum(['upi', 'cashfree_neft', 'manual']), status: z.enum(['prepared', 'pending_approval', 'processing', 'unknown', 'paid', 'failed', 'returned', 'manually_settled', 'cancelled_unsent']), membership: z.array(member).min(1), next_processing_at: stamp.nullable(), approved_retry_at: stamp.nullable() }).strict()),
  booking_page: page, payment_page: page,
}).strict();
export type SharedFinancialContract = z.infer<typeof sharedFinancialSchema>;

export function nextBookingPlan(completed: number, bankReady: boolean) {
  if (!Number.isSafeInteger(completed) || completed < 0) throw new Error('invalid certified count');
  return bankReady ? 'bank_daily' : completed < 3 ? 'upi_instant' : completed < 10 ? 'upi_daily' : 'upi_weekly';
}
export function originalBookingPlan(ordinal: number) {
  if (!Number.isSafeInteger(ordinal) || ordinal < 1) throw new Error('invalid ordinal');
  return ordinal <= 3 ? 'upi_instant' : ordinal <= 10 ? 'upi_daily' : 'upi_weekly';
}
export function validateFinancialContract(raw: unknown, accountKey: string) {
  const c = sharedFinancialSchema.parse(raw);
  if (c.account_key !== accountKey) throw new Error('account_mismatch');
  if (Date.parse(c.valid_until) <= Date.parse(c.server_now)) throw new Error('invalid_expiry');
  if (!c.history_certified) {
    if (c.eligible_completed_bookings !== null || c.instant_opportunities_remaining !== null || c.bookings_before_weekly !== null || c.plan !== 'unavailable') throw new Error('uncertified_progression');
  } else {
    const n = c.eligible_completed_bookings;
    if (n === null || c.instant_opportunities_remaining !== Math.max(0, 3 - n) || c.bookings_before_weekly !== Math.max(0, 10 - n)) throw new Error('invalid_progression');
    if (c.method !== 'none' && c.plan !== nextBookingPlan(n, c.bank_daily_eligible)) throw new Error('invalid_next_plan');
  }
  if (c.plan.startsWith('upi_') && (c.method !== 'upi' || !c.methods.some(m => m.method === 'upi' && m.status === 'accepted'))) throw new Error('invalid_upi_route');
  if (c.bank_daily_eligible && (c.method !== 'bank' || c.plan !== 'bank_daily' || c.bank_status !== 'accepted' || c.passbook_status !== 'accepted')) throw new Error('invalid_bank_readiness');
  if (c.upi_execution_authorized && (!c.feature_authorized || !c.upi_collection_authorized)) throw new Error('invalid_authorization');
  const { recorded_total_paise, ...exclusive } = c.summary;
  if (Object.values(exclusive).reduce((a, b) => a + b, 0) !== recorded_total_paise) throw new Error('overlapping_summary');
  const scheduleSafe = (state: string, at: string | null, retry: string | null) => {
    if (at && (state !== 'pending' && state !== 'prepared')) throw new Error('unsafe_countdown');
    if (at && (!c.feature_authorized || (c.method === 'upi' && !c.upi_execution_authorized) || Date.parse(at) <= Date.parse(c.server_now))) throw new Error('unauthorized_countdown');
    if (retry && (Date.parse(retry) <= Date.parse(c.server_now) || !['held', 'returned', 'failed'].includes(state))) throw new Error('invalid_retry_time');
  };
  scheduleSafe(c.payment_status, c.next_processing_at, c.approved_retry_at);
  if (new Set(c.bookings.map(b => b.id)).size !== c.bookings.length || new Set(c.payments.map(p => p.id)).size !== c.payments.length) throw new Error('duplicate_record');
  const active = new Set<string>();
  for (const b of c.bookings) scheduleSafe(b.status, b.next_processing_at, b.approved_retry_at);
  for (const p of c.payments) {
    scheduleSafe(p.status, p.next_processing_at, p.approved_retry_at);
    if (new Set(p.membership.map(m => m.obligation_id)).size !== p.membership.length) throw new Error('duplicate_membership');
    if (p.membership.reduce((a, m) => a + m.amount_paise, 0) !== p.amount_paise) throw new Error('payment_membership_mismatch');
    for (const m of p.membership) {
      if (m.active && active.has(m.obligation_id)) throw new Error('duplicate_active_allocation');
      if (m.active) active.add(m.obligation_id);
      const b = c.bookings.find(b => b.obligation_id === m.obligation_id);
      if (b && (b.id !== m.booking_id || b.earnings_paise !== m.amount_paise)) throw new Error('booking_membership_mismatch');
    }
  }
  return c;
}

/** Planning assumptions only, not bank-approved capacity. Five Saturdays is the peak month. */
export function upiCapacity(workers: number, weeklyPaise = 250000, onboardingWorkers = Math.ceil(workers * .1)) {
  for (const n of [workers, weeklyPaise, onboardingWorkers]) if (!Number.isSafeInteger(n) || n < 0) throw new Error('invalid capacity input');
  const onboarding = onboardingWorkers * 10; // upper bound: 3 instant + 7 distinct daily settlements
  const peakCount = workers + onboarding;
  const monthCount = 5 * workers + onboarding;
  // Conservative all-onboarding obligations on a peak day, at ₹179 per eligible booking.
  return { workers, onboardingWorkers, per_transfer_paise: weeklyPaise, daily_count: peakCount, monthly_count: monthCount,
    daily_amount_paise: workers * weeklyPaise + onboarding * 17900,
    monthly_amount_paise: workers * 5 * weeklyPaise + onboarding * 17900 };
}