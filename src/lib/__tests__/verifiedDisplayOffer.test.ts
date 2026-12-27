import { describe, expect, it } from 'vitest';
import { parseDisplaySnapshot } from '../verifiedDisplayOffer';

const server = Date.parse('2026-12-27T08:00:00Z');
const hint = { bookingId: 'b', bookingRequestId: 'r', offerGeneration: 3 };
const row = () => ({ id: 'r', booking_id: 'b', status: 'pending', timeout_at: new Date(server + 60000).toISOString(), offer_generation: 3,
  bookings: { id: 'b', status: 'pending', worker_id: null as string | null, booking_type: 'instant', prealert_sent: false } });
describe('authoritative pre-display snapshots', () => {
  it('120 delayed/duplicate/clock-skew synthetic attempts use server expiry, never pushed expiry', () => {
    for (let i = 0; i < 120; i++) {
      const r = row();
      if (i % 2) r.timeout_at = new Date(server - 28 * 60000).toISOString();
      const out = parseDisplaySnapshot([r], hint, server, 250);
      if (i % 2) expect(out).toBeNull();
      else expect(out?.remaining).toBe(58750);
    }
  });
  it.each(['lost', 'accepted', 'rejected', 'timed_out', 'cancelled'])('closed %s is non-actionable', status => {
    expect(parseDisplaySnapshot([{ ...row(), status }], hint, server, 0)).toBeNull();
  });
  it('rejects wrong booking, request and generation', () => {
    for (const h of [{ ...hint, bookingId: 'other' }, { ...hint, bookingRequestId: 'other' }, { ...hint, offerGeneration: 4 }])
      expect(parseDisplaySnapshot([row()], h, server, 0)).toBeNull();
  });
  it('requires unassigned pending booking and authoritative scheduled opening', () => {
    const r = row(); r.bookings.worker_id = 'other';
    expect(parseDisplaySnapshot([r], hint, server, 0)).toBeNull();
    r.bookings.worker_id = null; r.bookings.booking_type = 'scheduled';
    expect(parseDisplaySnapshot([r], hint, server, 0)).toBeNull();
    r.bookings.prealert_sent = true;
    expect(parseDisplaySnapshot([r], hint, server, 0)?.remaining).toBe(59000);
  });
  it('missing time, ambiguity, and slow expiry fail closed', () => {
    expect(parseDisplaySnapshot([row()], hint, NaN, 0)).toBeNull();
    expect(parseDisplaySnapshot([row(), row()], hint, server, 0)).toBeNull();
    expect(parseDisplaySnapshot([row()], hint, server, 60000)).toBeNull();
  });
});