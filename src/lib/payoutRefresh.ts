import { focusManager, type QueryClient } from "@tanstack/react-query";

/** Account-keyed read caches only; never executes a financial operation. */
export const PAYOUT_READ_KEYS = ["bank-verification-readiness", "worker-earned-totals", "imps-payout-history", "imps-payout-detail", "imps-earnings", "payout-programme-summary", "payout-v2-status", "my-bank-details", "payout-info-v1", "payout-readiness", "payout-booking-mappings", "payout-onboarding-config"] as const;
const refreshes = new WeakMap<QueryClient, { dirty: boolean; pending: Promise<void> }>();
export function refreshPayoutReads(client: QueryClient): Promise<void> {
  const existing = refreshes.get(client);
  if (existing) { existing.dirty = true; return existing.pending; }
  // A financial event can arrive after an in-flight snapshot was taken. Join it,
  // then fetch once more instead of either cancelling/restarting it or losing the event.
  const dirty = PAYOUT_READ_KEYS.some(key => client.getQueryCache().findAll({ queryKey: [key] })
    .some(query => query.isActive() && query.state.fetchStatus === 'fetching'));
  const entry = { dirty, pending: Promise.resolve() };
  entry.pending = Promise.resolve().then(async () => {
    const invalidate = () => {
      const refetchType = focusManager.isFocused() && document.visibilityState !== 'hidden' && navigator.onLine !== false ? 'active' : 'none';
      return Promise.all(PAYOUT_READ_KEYS.map(key => client.invalidateQueries({ queryKey: [key], refetchType }, { cancelRefetch: false })));
    };
    await invalidate();
    while (entry.dirty) {
      entry.dirty = false;
      await invalidate();
    }
  }).finally(() => { if (refreshes.get(client) === entry) refreshes.delete(client); });
  refreshes.set(client, entry);
  return entry.pending;
}