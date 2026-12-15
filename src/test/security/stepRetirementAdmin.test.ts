import { describe, expect, it } from 'vitest';
import { bookingLifecycleLabel } from '../../../docs/step-counter-removal-2026-12-15/admin/bookingLifecycle';
describe('staged Admin authoritative lifecycle display', () => {
  it('shows assignment without inventing acceptance', () => {
    expect(bookingLifecycleLabel({ status: 'assigned' })).toBe('Assigned');
  });
  it('shows acceptance from an actual acceptance state', () => {
    expect(bookingLifecycleLabel({ status: 'accepted' })).toBe('Accepted');
  });
  it('shows awaiting Start OTP only for flagged active assignments', () => {
    expect(bookingLifecycleLabel({ status: 'assigned', start_otp_required: true })).toBe('Awaiting Start OTP');
  });
  it('uses recorded start time to show service and End OTP pending', () => {
    expect(bookingLifecycleLabel({ status: 'started', started_at: '2026-12-15T00:00:00Z' })).toBe('Service started · Awaiting End OTP');
  });
  it('does not claim timestamp verification when that evidence is absent', () => {
    expect(bookingLifecycleLabel({ status: 'started' })).toBe('Started · Timestamp unavailable');
  });
  it('completed state wins over stale start information', () => {
    expect(bookingLifecycleLabel({ status: 'completed', start_otp_required: true })).toBe('Completed');
  });
  it('cancelled state is not worker inactivity', () => {
    expect(bookingLifecycleLabel({ status: 'cancelled' })).toBe('Cancelled');
  });
});
