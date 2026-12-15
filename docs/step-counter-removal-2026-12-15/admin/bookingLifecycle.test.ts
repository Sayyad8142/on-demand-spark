import { describe, expect, it } from 'vitest';
import { bookingLifecycleLabel } from './bookingLifecycle';

describe('authoritative booking lifecycle without movement telemetry', () => {
  it('does not infer acceptance from assignment alone', () => {
    expect(bookingLifecycleLabel({ status: 'assigned' })).toBe('Assigned');
  });
  it('shows an actual accepted state', () => {
    expect(bookingLifecycleLabel({ status: 'accepted' })).toBe('Accepted');
  });
  it('shows Start OTP pending for a flagged assignment', () => {
    expect(bookingLifecycleLabel({ status: 'assigned', start_otp_required: true })).toBe('Awaiting Start OTP');
  });
  it('shows service start from an actual started state and timestamp', () => {
    expect(bookingLifecycleLabel({ status: 'started', started_at: '2026-12-15T00:00:00Z' })).toBe('Service started · Awaiting End OTP');
  });
  it('does not invent missing start evidence', () => {
    expect(bookingLifecycleLabel({ status: 'started' })).toBe('Started · Timestamp unavailable');
  });
  it('completed wins over stale assignment evidence', () => {
    expect(bookingLifecycleLabel({ status: 'completed', start_otp_required: true })).toBe('Completed');
  });
  it('cancelled never becomes a worker movement failure', () => {
    expect(bookingLifecycleLabel({ status: 'cancelled' })).toBe('Cancelled');
  });
});