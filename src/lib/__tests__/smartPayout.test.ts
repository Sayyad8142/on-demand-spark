import { describe, it, expect } from 'vitest';
import { readSmartFixture, scenarios } from '../smartPayoutFixtures';
import { parseSmartPayout, processingRemaining, progressSegments, SMART_PAYOUT_CANDIDATE } from '../smartPayout';
import { smartDate, smartText } from '@/i18n/smartPayoutMessages';
describe('Smart payout proposal is display only', () => {
  it('is OFF in the ordinary test build', () => expect(SMART_PAYOUT_CANDIDATE).toBe(false));
  it.each(scenarios.filter(x=>!x.startsWith('contract-')))('accepts labelled %s fixtures', async name => expect((await readSmartFixture(name, 'a')).account_key).toBe('a'));
  it.each([0,1,2,3,4,9,10,11,12])('validates backend booking threshold %i without using success counts', async n => {
    const base = await readSmartFixture('instant', 'a'); const plan = n < 3 ? 'upi_instant' : n < 10 ? 'upi_daily' : 'upi_weekly';
    const s = parseSmartPayout({ ...base, plan, eligible_completed_bookings: n, instant_opportunities_remaining: Math.max(0,3-n), bookings_before_weekly: n < 3 ? 7 : Math.max(0,10-n) }, 'a');
    expect(progressSegments(s).filter(x => x.filled)).toHaveLength(Math.min(10,n));
    expect(() => parseSmartPayout({ ...s, plan: n < 3 ? 'upi_daily' : 'upi_instant' }, 'a')).toThrow();
  });
  it.each([0,3,4,10,11,100])('bank stage is independent of booking count %i', async n => { const s = await readSmartFixture('bank','a'); expect(parseSmartPayout({ ...s, eligible_completed_bookings:n },'a').plan).toBe('bank_daily'); });
  it('requires accepted bank AND passbook AND backend eligibility', async () => { const s = await readSmartFixture('bank','a'); for (const patch of [{ bank_status:'checking' },{ passbook_status:'checking' },{ bank_daily_eligible:false }]) expect(() => parseSmartPayout({ ...s,...patch },'a')).toThrow(); });
  it('never activates UPI collection from an accepted historical UPI', async () => expect((await readSmartFixture('daily','a')).upi_collection_authorized).toBe(false));
  it('refuses another account', async () => { const s = await readSmartFixture('daily','a'); expect(() => parseSmartPayout(s,'b')).toThrow('account_mismatch'); });
  it('retains booking classification after worker enters weekly', async () => { const s = await readSmartFixture('weekly','a'); expect(s.plan).toBe('upi_weekly'); expect(s.bookings[0].plan).toBe('upi_daily'); });
  it('refuses duplicate earnings and non-reconciled consolidated amounts', async () => { const s = await readSmartFixture('weekly','a'); expect(() => parseSmartPayout({ ...s, payments:[...s.payments,{ ...s.payments[0],id:'other' }] },'a')).toThrow(); expect(() => parseSmartPayout({ ...s, payments:[{ ...s.payments[0], amount_paise:1 }] },'a')).toThrow(); });
  it('manual settlement cannot masquerade as bank transfer', async () => { const s = await readSmartFixture('manual','a'); expect(() => parseSmartPayout({ ...s,payments:[{ ...s.payments[0],method:'cashfree_neft' }] },'a')).toThrow(); });
  it('anchors countdown to server, not device wall clock; refreshes exactly at cutoff', async () => { const s = await readSmartFixture('daily','countdown-test',false,0); const future = { ...s,valid_until:'2026-12-21T10:00:00+05:30' }; expect(processingRemaining(future,0)).toEqual({ kind:'countdown',ms:36000000 }); expect(processingRemaining(future,36000000)).toEqual({ kind:'refresh' }); expect(processingRemaining(future,36000001)).toEqual({ kind:'refresh' }); expect(processingRemaining(s,300000)).toEqual({ kind:'refresh' }); });
  it.each(['processing','failed','returned','review','held'] as const)('does not invent time for %s', async x => expect(processingRemaining(await readSmartFixture(x,'a'),0).kind).toBe('status'));
  it('IST date is independent of machine timezone', () => expect(smartDate('2026-12-26T14:30:00Z','en')).toContain('8:00 pm'));
  it.each(['en','hi','te'] as const)('interpolates actual counts in %s', lang => expect(smartText('weeklyLeft',lang,{ n:5 })).toContain('5'));
});
