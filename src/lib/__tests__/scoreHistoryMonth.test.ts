import { describe, it, expect } from 'vitest';
import { hasCompleteScoreMonth, istDay, scoreMonth, monthScoreChanges, isNaturalScoreExpiry } from '../scoreHistoryMonth';
import type { ScoreChange } from '../performanceScoreHistory';
const entry = (sequence: string, server_at: string, difference = '5.00', reason_code = 'booking_completed'): ScoreChange => ({ event_id: sequence, sequence, server_at, difference, reason_code, reason_codes: [reason_code], previous_score: '50', updated_score: '55', component_changes: {}, booking_id: null, policy_version: 'current' });
describe('read-only IST monthly score display', () => {
  it('certifies zero only with whole-month server coverage, not a mid-month opening or legacy response', () => {
    const history = { available: true, items: [], next_cursor: null, opening_score: '39', current_score: '39', total_difference: '0', reconciled: true, tracking_start: '2026-11-30T18:30:00Z', history_complete: true };
    expect(hasCompleteScoreMonth(history, '2026-12-01')).toBe(true);
    expect(hasCompleteScoreMonth({ ...history, tracking_start: '2026-11-30T18:30:00.001Z' }, '2026-12-01')).toBe(false);
    expect(hasCompleteScoreMonth({ ...history, history_complete: false }, '2026-12-01')).toBe(false);
    expect(hasCompleteScoreMonth({ ...history, tracking_start: null }, '2026-12-01')).toBe(false);
    expect(hasCompleteScoreMonth({ ...history, reconciled: false }, '2026-12-01')).toBe(false);
  });
  it('defaults to the IST month, not device/UTC day, and handles January rollover', () => {
    expect(scoreMonth(new Date('2026-12-31T18:30:00Z'))).toEqual({ start: '2027-01-01', end: '2027-02-01' });
    expect(scoreMonth(new Date('2026-12-31T18:30:00Z'), true)).toEqual({ start: '2026-12-01', end: '2027-01-01' });
    expect(istDay('2026-11-30T18:30:00Z')).toBe('2026-12-01');
  });
  it('includes both boundaries correctly, keeps every same-day event and orders newest first', () => {
    const items = [entry('1', '2026-11-30T18:29:59Z'), entry('2', '2026-11-30T18:30:00Z'), entry('3', '2026-12-17T18:30:00Z', '-10'), entry('4', '2026-12-18T10:00:00Z', '2'), entry('5', '2026-12-31T18:30:00Z')];
    const result = monthScoreChanges(items, { start: '2026-12-01', end: '2027-01-01' });
    expect(result.groups.map(([date, entries]) => [date, entries.map(e => e.sequence)])).toEqual([['2026-12-18', ['4', '3']], ['2026-12-01', ['2']]]);
    expect(result.gained).toBe('7'); expect(result.lost).toBe('10'); expect(result.count).toBe(3);
  });
  it('sums recorded positive and negative decimals without float rounding or reconstructing scores', () => {
    const result = monthScoreChanges([entry('1', '2026-12-18T01:00Z', '0.1'), entry('2', '2026-12-18T02:00Z', '0.2'), entry('3', '2026-12-18T03:00Z', '-0.000001')], scoreMonth(new Date('2026-12-18')));
    expect(result.gained).toBe('0.3'); expect(result.lost).toBe('0.000001');
  });
  it('distinguishes explicit natural expiry from penalties and mixed changes', () => {
    expect(isNaturalScoreExpiry(entry('1', '', '-5', 'completed_expired'))).toBe(true);
    expect(isNaturalScoreExpiry(entry('2', '', '-5', 'activity_expired'))).toBe(true);
    expect(isNaturalScoreExpiry(entry('3', '', '-10', 'penalty_added'))).toBe(false);
    expect(isNaturalScoreExpiry({ ...entry('4', ''), reason_codes: ['completed_expired', 'penalty_added'] })).toBe(false);
  });
  it('never double counts duplicated events across pages', () => {
    const row = entry('1', '2026-12-18');
    expect(() => monthScoreChanges([row, row], scoreMonth(new Date()))).toThrow('Duplicate');
  });
  it('leap-year last month and equal-time sequence ordering remain stable', () => {
    expect(scoreMonth(new Date('2028-03-01'), true)).toEqual({ start: '2028-02-01', end: '2028-03-01' });
    expect(monthScoreChanges([entry('1', '2026-12-18'), entry('2', '2026-12-18')], scoreMonth(new Date('2026-12-18'))).groups[0][1].map(e => e.sequence)).toEqual(['2', '1']);
  });
});