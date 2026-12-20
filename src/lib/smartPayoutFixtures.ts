import { parseSmartPayout, type SmartPayout, type SmartPlan, type SmartStatus } from './smartPayout';
/** Entirely invented data for isolated visual testing; no registration, transfer or RPC. */
export const scenarios = ['instant', 'daily', 'weekly', 'bank', 'missing', 'checking', 'processing', 'review', 'failed', 'returned', 'held', 'manual'] as const;
export type Scenario = typeof scenarios[number];
const clocks = new Map<string, number>();
export async function readSmartFixture(scenario: Scenario, account: string, failure = false, monotonicNow = performance.now()): Promise<SmartPayout> {
  await Promise.resolve();
  if (failure) throw new Error('simulated_network_failure');
  const clockKey = `${account}:${scenario}`;
  if (!clocks.has(clockKey)) clocks.set(clockKey, monotonicNow);
  const elapsed = Math.max(0, monotonicNow - clocks.get(clockKey)!);
  const serverNow = Date.parse('2026-12-20T10:00:00+05:30') + elapsed;
  const bank = scenario === 'bank';
  const none = scenario === 'missing';
  const plan: SmartPlan = bank ? 'bank_daily' : none ? 'unavailable' : scenario === 'instant' ? 'upi_instant' : scenario === 'daily' ? 'upi_daily' : 'upi_weekly';
  const n = scenario === 'instant' ? 1 : scenario === 'daily' ? 5 : 11;
  let status: SmartStatus = scenario === 'manual' ? 'manually_settled' : ['processing','review','failed','returned','held'].includes(scenario) ? scenario as SmartStatus : none ? 'held' : 'scheduled';
  let next = status === 'scheduled' ? (plan === 'upi_instant' ? '2026-12-20T10:01:00+05:30' : plan === 'upi_weekly' ? '2026-12-26T20:00:00+05:30' : '2026-12-20T20:00:00+05:30') : null;
  if (next && serverNow >= Date.parse(next)) { status = 'processing'; next = null; }
  return parseSmartPayout({ contract: 'smart-payout-proposal-v1', account_key: account, revision: `${scenario}-1`, server_now: new Date(serverNow).toISOString(), valid_until: new Date(serverNow + 300000).toISOString(),
    method: bank ? 'bank' : none ? 'none' : 'upi', plan, eligible_completed_bookings: n,
    instant_opportunities_remaining: plan === 'upi_instant' ? 2 : 0, bookings_before_weekly: plan === 'upi_instant' ? 9 : plan === 'upi_daily' ? 5 : 0,
    bank_status: bank ? 'accepted' : scenario === 'checking' ? 'checking' : 'not_added', passbook_status: bank ? 'accepted' : scenario === 'checking' ? 'checking' : 'missing', bank_daily_eligible: bank,
    upi_collection_authorized: false, upi_status: none || bank ? 'inactive' : 'accepted', payment_status: status,
    pending_paise: 68000, processing_paise: status === 'processing' ? 48000 : 0, paid_paise: 32000, held_paise: none || status === 'held' ? 68000 : 0, next_processing_at: next,
    bookings: [{ id: 'DEMO-101', completed_at: '2026-12-19T17:10:00+05:30', earnings_paise: 24000, plan: 'upi_daily', status, next_processing_at: status === 'scheduled' ? '2026-12-20T20:00:00+05:30' : null }, { id: 'DEMO-102', completed_at: '2026-12-19T18:30:00+05:30', earnings_paise: 24000, plan, status, next_processing_at: next }],
    payments: [{ id: 'DEMO-PAY-1', amount_paise: 48000, at: '2026-12-19T20:00:00+05:30', method: scenario === 'manual' ? 'manual' : bank ? 'cashfree_neft' : 'upi', plan, status, reference: 'DEMO-REFERENCE-NOT-A-TRANSFER', booking_ids: ['DEMO-101', 'DEMO-102'] }],
  }, account);
}
