import { createHybridPayoutClient, type Page, type PayoutHistoryItem } from "@/lib/hybridPayoutApi";
import type { PayoutInfoItem } from "@/lib/payoutInfoV1";

export interface BookingPayoutTarget { bookingId: string; payoutId?: string | null }
/** Exact IDs only. Older bookings outside the compact info reply use paginated own-worker history. */
export async function readBookingPayouts(targets: BookingPayoutTarget[], load = (cursor: string | null): Promise<Page<PayoutHistoryItem>> => createHybridPayoutClient(undefined, true).getHistory(cursor, 50)): Promise<PayoutInfoItem[]> {
  const missing = new Map(targets.map(t => [t.bookingId, t]));
  const found = new Map<string, PayoutInfoItem>();
  let cursor: string | null = null;
  const seen = new Set<string>();
  for (let n = 0; n < 50 && missing.size; n++) {
    const page = await load(cursor);
    for (const h of page.items) {
      const ids = h.bookingIds ?? [];
      for (const [booking, target] of missing) {
        if (!ids.includes(booking) && !(ids.length === 0 && target.payoutId === h.payoutId)) continue;
        missing.delete(booking);
        found.set(h.payoutId, {
          payoutId: h.payoutId, payoutType: h.payoutType, provider: null, amountInr: h.amountInr,
          rawStatus: h.status, statusCode: h.statusCode ?? ({ paid: "PAID", processing: "PROCESSING", initiating: "PROCESSING", failed: "TRANSFER_FAILED", retry_scheduled: "RETRY_SCHEDULED", held: "ON_HOLD", prepared: "SCHEDULED", created: "AWAITING_PAYOUT" } as Record<string, string>)[h.status] ?? "UNDER_REVIEW",
          reasonCode: h.historicalDisposition === "transfer_review" ? "HISTORICAL_PRE_CUTOFF" : null, reasonText: null,
          bookingCount: h.bookingCount, bookingIds: ids, bookingIdsRecorded: ids.length > 0,
          scheduledAt: null, reference: h.reference, createdAt: h.createdAt, paidAt: h.paidAt, failedAt: null,
          destination: null, destinationRecorded: false, historical: !!h.historicalDisposition,
          transferMethod: h.transferMethod ?? null, transferMethodRequested: h.transferMethodRequested === true,
          retryStatus: h.retryStatus ?? null, nextRetryAt: h.nextRetryAt ?? null, attemptCount: h.attemptCount ?? 0,
        });
      }
    }
    if (!page.nextCursor || missing.size === 0) return [...found.values()];
    if (seen.has(page.nextCursor)) throw new Error("payout_cursor_repeated");
    seen.add(page.nextCursor); cursor = page.nextCursor;
  }
  if (missing.size) throw new Error("payout_history_incomplete");
  return [...found.values()];
}