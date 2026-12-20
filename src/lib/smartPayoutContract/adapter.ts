import { validateFinancialContract, type SharedFinancialContract } from './sharedFinancial';

// Adoption overlay only: no transport, provider, hosted feature switch or financial writer.
export type Result = { kind: 'ready'; data: SharedFinancialContract } | {
  kind: 'fallback'; reason: 'missing' | 'inactive' | 'incompatible' | 'expired' | 'account_mismatch' | 'uncertified';
};
export function adaptWorkerV2(raw: unknown, establishedAccountKey: string, elapsedMs = 0): Result {
  if (!raw) return { kind: 'fallback', reason: 'missing' };
  let c: SharedFinancialContract;
  try { c = validateFinancialContract(raw, establishedAccountKey); }
  catch (e) { return { kind: 'fallback', reason: e instanceof Error && e.message === 'account_mismatch' ? 'account_mismatch' : 'incompatible' }; }
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || Date.parse(c.server_now) + elapsedMs >= Date.parse(c.valid_until)) return { kind: 'fallback', reason: 'expired' };
  if (!c.feature_authorized) return { kind: 'fallback', reason: 'inactive' };
  if (!c.history_certified) return { kind: 'fallback', reason: 'uncertified' };
  if (c.method === 'none' && c.plan !== 'unavailable') return { kind: 'fallback', reason: 'incompatible' };
  for (const p of c.payments) {
    if ((p.method === 'manual') !== (p.status === 'manually_settled')) return { kind: 'fallback', reason: 'incompatible' };
    if (p.status === 'cancelled_unsent' && p.membership.some(m => m.active)) return { kind: 'fallback', reason: 'incompatible' };
    if (p.next_processing_at && p.method === 'upi' && !c.upi_execution_authorized) return { kind: 'fallback', reason: 'incompatible' };
  }
  return { kind: 'ready', data: c };
}

export function mergeWorkerV2Pages(first: SharedFinancialContract, next: SharedFinancialContract, key: string, elapsedMs = 0): Result {
  const a = adaptWorkerV2(first, key, elapsedMs), b = adaptWorkerV2(next, key, elapsedMs);
  if (a.kind !== 'ready') return a;
  if (b.kind !== 'ready') return b;
  // Server leases may differ between fetches. Use the original (earliest) lease, never extend it by pagination.
  const stable = (c: SharedFinancialContract) => JSON.stringify({ ...c, bookings: [], payments: [], booking_page: null, payment_page: null, server_now: null, valid_until: null });
  if (first.revision !== next.revision || stable(first) !== stable(next) || Date.parse(next.server_now) < Date.parse(first.server_now)) return { kind: 'fallback', reason: 'incompatible' };
  return adaptWorkerV2({ ...first, bookings: [...first.bookings, ...next.bookings], payments: [...first.payments, ...next.payments], booking_page: next.booking_page, payment_page: next.payment_page }, key, elapsedMs);
}

export function processingState(c: SharedFinancialContract, elapsedMs: number) {
  const result = adaptWorkerV2(c, c.account_key, elapsedMs);
  if (result.kind !== 'ready') return { kind: 'refresh' as const };
  if (!c.next_processing_at) return { kind: 'status' as const };
  const ms = Date.parse(c.next_processing_at) - Date.parse(c.server_now) - elapsedMs;
  return ms > 0 ? { kind: 'countdown' as const, ms } : { kind: 'refresh' as const };
}