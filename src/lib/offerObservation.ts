/** Supplementary device evidence only. Never authorizes a response or infers FCM delivery. */
export function numericOfferGeneration(value: unknown): number | undefined {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : undefined;
}
export function tokenOfferGeneration(token: string | null | undefined): number | undefined {
  try {
    const part = token?.split('.')[1];
    if (!part) return undefined;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return numericOfferGeneration(JSON.parse(atob(b64 + '='.repeat((4 - b64.length % 4) % 4))).g);
  } catch { return undefined; }
}
const offers = new Map<string, { generation: number; at: number; deadline?: string }>();
export function rememberOfferObservation(requestId: string | undefined, generation: unknown, deadline?: string) {
  const n = numericOfferGeneration(generation);
  if (!requestId || n === undefined) return;
  if (offers.size >= 100) offers.delete(offers.keys().next().value);
  offers.set(requestId, { generation: n, at: Date.now(), deadline });
}
export function recallOfferGeneration(requestId?: string, deadline?: string): number | undefined {
  const hit = requestId ? offers.get(requestId) : undefined;
  // A deadline mismatch never attributes an old observation to the newer round.
  return hit && Date.now() - hit.at < 24 * 60 * 60 * 1000 && (!deadline || hit.deadline === deadline) ? hit.generation : undefined;
}
export function clearOfferObservations() { offers.clear(); }

export type OfferOutcome = 'accepted' | 'manual_rejected' | 'no_response' | 'unverified_expiry' | 'technical_failure' | 'withdrawn' | 'assigned_elsewhere' | 'pending' | 'unknown';
/** Display-only classification; no client tap/failure can remove or alter a server response. */
export function classifyOfferEvidence(input: { status?: string; serverConfirmed?: boolean; manualResponseConfirmed?: boolean; explicitReceipt?: boolean; visible?: boolean; generationMatches?: boolean; sufficientExposure?: boolean }): OfferOutcome {
  if (!input.serverConfirmed) return 'unknown';
  if (input.status === 'accepted') return 'accepted';
  if (input.status === 'rejected') return input.manualResponseConfirmed ? 'manual_rejected' : 'unknown';
  if (['timed_out', 'timeout', 'expired'].includes(input.status ?? '')) return input.generationMatches && input.visible && input.sufficientExposure ? 'no_response' : 'unverified_expiry';
  if (['expired_unsent', 'failed', 'delivery_failed', 'not_delivered', 'unreachable'].includes(input.status ?? '')) return 'technical_failure';
  if (['cancelled', 'withdrawn'].includes(input.status ?? '')) return 'withdrawn';
  if (input.status === 'lost') return 'assigned_elsewhere';
  if (['pending', 'sent', 'queued'].includes(input.status ?? '')) return 'pending';
  return 'unknown';
}
