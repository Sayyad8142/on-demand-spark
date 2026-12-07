/**
 * offer-v2 (live Admin contract, read from production 2026-12-07):
 *   try_accept_booking_v2(p_booking_id, p_booking_request_id, p_offer_generation int)
 *   reject_booking_offer_v2(p_booking_id, p_booking_request_id, p_offer_generation int)
 * Refusals: { success:false, stale:true, error, current_generation }.
 * Accept success = accept_booking_authoritative answer (+contract:'offer-v2').
 * Reject success needs success && confirmed.
 * Server generation increments only when an open offer's timeout_at is extended
 * or a closed offer is reopened, so a tapped deadline older than the server's
 * means the tap belongs to an earlier generation.
 */
export const OFFER_V2_ENABLED = true;
export const ACCEPT_V2_RPC = "try_accept_booking_v2" as const;
export const REJECT_V2_RPC = "reject_booking_offer_v2" as const;

export type OfferV2Identity = { requestId: string; generation: number };

/** Identity for a v2 call, or null to use the legacy endpoint. */
export function offerV2Identity(row: { id?: unknown; offer_generation?: unknown } | null | undefined): OfferV2Identity | null {
  if (!OFFER_V2_ENABLED || !row) return null;
  const id = typeof row.id === "string" ? row.id : "";
  const gen = row.offer_generation;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  if (typeof gen !== "number" || !Number.isInteger(gen) || gen < 1) return null;
  return { requestId: id, generation: gen };
}

/** True when the server deadline is later than the tapped one: a newer generation. */
export function tapIsOlderGeneration(tappedTimeoutAt: string | undefined, serverTimeoutAt: string | null | undefined): boolean {
  if (!tappedTimeoutAt || !serverTimeoutAt) return false;
  const tapped = Date.parse(tappedTimeoutAt), server = Date.parse(serverTimeoutAt);
  return Number.isFinite(tapped) && Number.isFinite(server) && server - tapped > 1000;
}

const GONE = new Set(["stale-offer-generation", "offer-closed", "offer-expired", "request-not-found", "booking-already-accepted"]);
/** Maps a v2 refusal to the app's existing error vocabulary; null when not a closed-offer refusal. */
export function v2ClosedError(error: unknown): string | null {
  if (typeof error !== "string" || !GONE.has(error)) return null;
  return error === "offer-expired" ? "offer-expired" : "offer-closed";
}
