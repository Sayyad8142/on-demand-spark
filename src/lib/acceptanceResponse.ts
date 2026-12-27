/** Additive Admin d6de43ce codes; legacy errors remain supported. Display only. */
const ERRORS: Record<string, string> = {
  NOT_AUTHENTICATED: 'session-expired',
  INVALID_ARGUMENT: 'offer-closed',
  WORKER_NOT_FOUND: 'not-offered',
  BOOKING_NOT_FOUND: 'booking-not-found',
  NOT_OFFERED: 'not-offered',
  OFFER_IDENTITY_REQUIRED: 'offer-closed',
  STALE_GENERATION: 'offer-closed',
  ALREADY_ASSIGNED: 'already-assigned',
  BOOKING_CLOSED: 'booking-closed',
  SCHEDULED_NOT_OPEN: 'Scheduled booking is not open for acceptance yet.',
  OFFER_CLOSED: 'offer-closed',
  OFFER_EXPIRED: 'offer-expired',
  APP_UPDATE_REQUIRED: 'app-update-required',
  WORKER_INACTIVE: 'Your account is not active',
  WORKER_BLOCKED: 'Your account is blocked',
  WORKER_UNAVAILABLE: 'You are not available',
  WORKER_BUSY: 'Worker is already busy',
  SERVICE_MISMATCH: 'Service mismatch',
  COMMUNITY_MISMATCH: 'Community mismatch',
  PREFERRED_WORKER_RESERVED: 'offer-closed',
  VALIDATION_REFUSED: 'Your account is not eligible',
  ACCEPTANCE_CLOSED: 'acceptance-closed',
  RETRYABLE_DATABASE_ERROR: 'Unable to confirm. Please try again.',
  DATABASE_REJECTED: 'Unable to confirm. Please try again.',
};
export function acceptanceError(answer: { code?: unknown; error?: unknown } | null | undefined): string {
  const code = typeof answer?.code === 'string' ? answer.code : '';
  if (Object.prototype.hasOwnProperty.call(ERRORS, code)) return ERRORS[code];
  return typeof answer?.error === 'string' && answer.error.trim() ? answer.error : 'Unable to confirm. Please try again.';
}