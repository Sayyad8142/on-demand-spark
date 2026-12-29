import { mandatoryAcceptanceBlocked } from "@/lib/updateRuntime";
import { supabase } from "@/integrations/supabase/client";
import { ackBookingDelivery } from "@/lib/bookingAck";
import { isAcceptanceClosedError, ACCEPTANCE_CLOSED_MESSAGE } from "@/lib/acceptanceClosed";
import { offerAcceptanceRpc, FAVORITE_V1_STATUS_ENABLED, OFFER_STATUS_RPC } from '@/lib/offerAcceptanceContract';
import { offerV2Identity, tapIsOlderGeneration, v2ClosedError, ACCEPT_V2_RPC, REJECT_V2_RPC, type OfferV2Identity } from '@/lib/offerV2';
import { parseFavoriteOfferStatus, favoriteLocalDeadline } from '@/lib/favoriteOfferStatus';
import { boundedRead } from '@/lib/requestTimeout';
import { acceptanceError } from '@/lib/acceptanceResponse';

type RpcError = { message: string; code?: string } | null;
type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: RpcError }>;
const callRpc = supabase.rpc.bind(supabase) as unknown as LooseRpc;
function boundedRequest<T>(start: () => PromiseLike<T>, ms = 6_000): Promise<T> {
  return boundedRead(signal => {
    const request = start() as PromiseLike<T> & { abortSignal?: (signal: AbortSignal) => PromiseLike<T> };
    return request.abortSignal ? request.abortSignal(signal) : request;
  }, undefined, ms);
}

// Helper to ensure session is valid before making API calls
async function ensureValidSession(): Promise<'valid' | 'signed_out' | 'unavailable'> {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error) return 'unavailable';
    if (!session) {
      console.error('❌ No valid session for API call');
      return 'signed_out';
    }
    
    // Check if token is about to expire (within 2 minutes)
    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
    const twoMinutes = 2 * 60 * 1000;
    
    if (Date.now() > expiresAt - twoMinutes) {
      console.log('🔄 Token expiring, refreshing before API call...');
      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) {
        console.error('❌ Failed to refresh session:', refreshError);
        return 'unavailable';
      }
    }
    
    const { data: after, error: afterError } = await supabase.auth.getSession();
    return afterError ? 'unavailable' : after.session?.user?.id === session.user?.id ? 'valid' : 'signed_out';
  } catch (error) {
    console.error('❌ Error checking session:', error);
    return 'unavailable';
  }
}

export async function tryAccept(
  bookingId: string,
  _workerId?: string,
  originalTimeoutAt?: string,
  originalRequestId?: string,
  displayLease?: { remaining: () => number; generation?: number },
): Promise<{ success: boolean; error?: string; acceptanceClosed?: boolean; alreadyAccepted?: boolean }> {
  const clientEventAt = new Date().toISOString();
  // Capture intent at entry, before asynchronous checks; it is never a confirmed response.
  void ackBookingDelivery({ bookingId, bookingRequestId: originalRequestId, timeoutAt: originalTimeoutAt, clientEventAt, event: "accept_tapped" }).catch(() => {});
  if (mandatoryAcceptanceBlocked()) return { success: false, error: "App Update Required" };
  // Ensure valid session before accepting
  const sessionValid = await ensureValidSession();
  if (sessionValid !== 'valid') {
    return { success: false, error: sessionValid === 'unavailable' ? 'Network issue. Please try again.' : "Session expired. Please log in again." };
  }

  // A targeted, unexpired server offer is the admission authority. Re-reading
  // scheduled dates here added latency and interpreted IST using the phone zone.
  // Resolve from the login, never from a caller-supplied worker id.
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user?.id) return { success: false, error: "Session expired. Please log in again." };
  // A timed-out response may have committed. Recover only an assignment read
  // from the server for THIS session's worker; never repeat effects or guess.
  const recoverAssignment = async (): Promise<'assigned' | 'not_assigned' | 'unavailable'> => {
    const { data: current } = await supabase.auth.getSession();
    if (current.session?.user.id !== session.user.id) return 'unavailable';
    let { data: worker, error: workerError } = await boundedRequest(() => supabase.from("workers")
      .select("id").eq("user_id", session.user.id).maybeSingle()).catch(() => ({ data: null, error: { message: "read-failed" } }));
    if (workerError) return 'unavailable';
    if (!worker) ({ data: worker, error: workerError } = await boundedRequest(() => supabase.from('workers').select('id').eq('id', session.user.id).maybeSingle()).catch(() => ({ data: null, error: { message: 'read-failed' } })));
    if (workerError) return 'unavailable';
    if (!worker) return 'not_assigned';
    const { data: assigned, error: readError } = await boundedRequest(() => supabase.from("bookings")
      .select("id, worker_id, status").eq("id", bookingId).eq("worker_id", worker.id).maybeSingle()).catch(() => ({ data: null, error: { message: "read-failed" } }));
    const { data: after } = await supabase.auth.getSession();
    if (readError || after.session?.user.id !== session.user.id) return 'unavailable';
    return assigned?.id === bookingId
      && assigned.worker_id === worker.id
      && ["assigned", "accepted", "on_the_way", "started", "confirmed", "in_progress"].includes(assigned.status) ? 'assigned' : 'not_assigned';
  };
  let deadline: number;
  let v2: OfferV2Identity | null = null;
  if (FAVORITE_V1_STATUS_ENABLED) {
    const { data, error } = await callRpc(OFFER_STATUS_RPC, { p_booking_id: bookingId });
    if (error) return { success: false, error: 'Network issue. Please try again.' };
    const status = !error && parseFavoriteOfferStatus(data, { bookingId, requestId: originalRequestId });
    const local = status && favoriteLocalDeadline(status, Date.now(), originalTimeoutAt ? Date.parse(originalTimeoutAt) : undefined);
    if (!local) return { success: false, error: "offer-closed" };
    deadline = local;
  } else {
  let requestQuery = supabase
    .from("booking_requests")
    .select("id, status, timeout_at, offer_generation")
    .eq("booking_id", bookingId);
  // JWT-verified booking_requests RLS restricts this read to the login's own
  // worker. Resolve the worker separately only for assignment recovery.
  if (originalRequestId) requestQuery = requestQuery.eq('id', originalRequestId);
  const { data: activeRequest, error: requestError } = await boundedRequest(() => requestQuery.maybeSingle());
  if (requestError) return { success: false, error: "Unable to check offer. Please try again." };
  if (!activeRequest || !["pending", "sent", "queued"].includes(activeRequest.status)) {
    const recovered = await recoverAssignment();
    if (recovered === 'assigned') return { success: true, alreadyAccepted: true };
    if (recovered === 'unavailable') return { success: false, error: 'Network issue. Please try again.' };
    return { success: false, error: activeRequest?.status === "lost" ? "booking-already-accepted" : "not-offered" };
  }
  const serverDeadline = Date.parse(activeRequest.timeout_at ?? "");
  const originalDeadline = originalTimeoutAt ? Date.parse(originalTimeoutAt) : serverDeadline;
  deadline = Math.min(serverDeadline, originalDeadline);
  v2 = offerV2Identity(activeRequest);
  if (displayLease?.generation != null && v2?.generation !== displayLease.generation) return { success: false, error: "offer-closed" };
  if (!Number.isFinite(deadline)) return { success: false, error: "Unable to check offer. Please try again." };
  if (displayLease ? displayLease.remaining() <= 0 || serverDeadline < originalDeadline : deadline <= Date.now()) return { success: false, error: "offer-expired" };
  if (tapIsOlderGeneration(originalTimeoutAt, activeRequest.timeout_at)) return { success: false, error: "offer-closed" };
  }

  
  // ACK that the worker tapped Accept (fire-and-forget, never blocks)
  ackBookingDelivery({ bookingId, bookingRequestId: originalRequestId, timeoutAt: originalTimeoutAt, event: "worker_seen" }).catch(() => {});


  // Recheck after asynchronous preflight; the server remains the final authority.
  if (displayLease ? displayLease.remaining() <= 0 : deadline <= Date.now()) return { success: false, error: "offer-expired" };
  const { data: beforeSend } = await supabase.auth.getSession();
  if (beforeSend.session?.user.id !== session.user.id) return { success: false, error: "Session changed. Please log in again." };
  const send = () => boundedRequest(() => v2
    ? callRpc(ACCEPT_V2_RPC, { p_booking_id: bookingId, p_booking_request_id: v2.requestId, p_offer_generation: v2.generation })
    : callRpc(offerAcceptanceRpc(), { p_booking_id: bookingId }), 10_000)
    .catch(() => ({ data: null, error: { message: "Couldn't confirm the booking. Please try again." } }));
  let { data, error } = await send();
  // One token-race retry, same endpoint and exact offer identity, never an
  // acceptance fallback. The original offer deadline still applies.
  if (error && /jwt|401|token.*expired/i.test(error.message)) {
    const { error: refreshError } = await supabase.auth.refreshSession();
    const { data: refreshed } = await supabase.auth.getSession();
    if (!refreshError && refreshed.session?.user.id === session.user.id && (displayLease ? displayLease.remaining() > 0 : deadline > Date.now())) ({ data, error } = await send());
  }
  const { data: afterSend } = await supabase.auth.getSession();
  if (afterSend.session?.user.id !== session.user.id) return { success: false, error: "Session changed. Please log in again." };
  
  if (error) {
    if (isAcceptanceClosedError(error)) {
      // Outside operating hours — final answer, never retried.
      return { success: false, acceptanceClosed: true, error: ACCEPTANCE_CLOSED_MESSAGE };
    }
    if (await recoverAssignment() === 'assigned') return { success: true, alreadyAccepted: true };
    console.error("❌ RPC error accepting booking:", error);
    return { success: false, error: error.message };
  }
  
  const result = data as { success?: boolean; accepted?: boolean; error?: string; code?: string; offer?: unknown; already_accepted?: unknown } | null;
  
  if (result?.success !== true || result.accepted === false) {
    if (await recoverAssignment() === 'assigned') return { success: true, alreadyAccepted: true };
    console.error("❌ Booking accept failed:", result?.error);
    const serverError = acceptanceError(result);
    if (serverError === 'acceptance-closed') return { success: false, acceptanceClosed: true, error: ACCEPTANCE_CLOSED_MESSAGE };
    const closed = (result as { stale?: boolean } | null)?.stale === true ? v2ClosedError(serverError) : null;
    if (closed) return { success: false, error: closed };
    // favorite-v1 (additive): a server-confirmed non-actionable offer is closed, not retried.
    const offer = parseFavoriteOfferStatus(result?.offer, { bookingId, requestId: originalRequestId });
    if (offer && !offer.actionable) return { success: false, error: "offer-closed" };
    return { success: false, error: serverError };
  }
  
  console.log("✅ Booking accepted successfully");

  return result.already_accepted === true ? { success: true, alreadyAccepted: true } : { success: true };
}

export type RejectResult = {
  success: boolean;
  shouldNotify: boolean;
  /** true when the offer is gone (expired / taken) — safe to close the popup */
  offerGone?: boolean;
  error?: string;
};

/**
 * Reject an offer. Success is reported ONLY when the backend confirms it.
 * The worker is resolved server-side from the signed-in session
 * (reject_booking_offer), never from a client-supplied id.
 */
export async function rejectBooking(bookingId: string, _workerId?: string, originalTimeoutAt?: string, originalRequestId?: string, displayLease?: { remaining: () => number; generation?: number }): Promise<RejectResult> {
  // Record the tap first — independent of whether the rejection is confirmed.
  ackBookingDelivery({ bookingId, bookingRequestId: originalRequestId, timeoutAt: originalTimeoutAt, event: "worker_seen" }).catch(() => {});
  ackBookingDelivery({ bookingId, bookingRequestId: originalRequestId, timeoutAt: originalTimeoutAt, event: "reject_tapped" }).catch(() => {});

  // A tap from an expired notification must never act on a newer reopened
  // offer for the same booking (reject_booking_offer is keyed by booking only).
  const tappedDeadline = originalTimeoutAt ? Date.parse(originalTimeoutAt) : NaN;
  if (displayLease ? displayLease.remaining() <= 0 : Number.isFinite(tappedDeadline) && tappedDeadline <= Date.now()) {
    return { success: false, shouldNotify: false, offerGone: true, error: "offer-expired" };
  }

  const sessionValid = await ensureValidSession();
  if (sessionValid !== 'valid') {
    return { success: false, shouldNotify: false, error: sessionValid === 'unavailable' ? 'network' : "session-expired" };
  }
  const { data: initiating, error: initiatingError } = await supabase.auth.getSession();
  if (initiatingError || !initiating.session) return { success: false, shouldNotify: false, error: 'network' };
  const accountId = initiating.session.user.id;

  // offer-v2: name the exact offer generation the worker saw.
  let v2: OfferV2Identity | null = null;
  {
    let q = supabase.from("booking_requests").select("id, status, timeout_at, offer_generation").eq("booking_id", bookingId);
    if (originalRequestId) q = q.eq("id", originalRequestId);
    // An unavailable preflight never chooses a different acceptance generation.
    let row: { id: string; offer_generation: number; timeout_at: string | null } | null = null;
    try { const { data: rows, error: readError } = await boundedRequest(() => q.order("created_at", { ascending: false }).limit(1)); if (readError) return { success: false, shouldNotify: false, error: 'network' }; row = rows?.[0] ?? null; } catch { return { success: false, shouldNotify: false, error: 'network' }; }
    if (row && tapIsOlderGeneration(originalTimeoutAt, row.timeout_at)) {
      return { success: false, shouldNotify: false, offerGone: true, error: "offer-closed" };
    }
    v2 = offerV2Identity(row);
    if (displayLease?.generation != null && v2?.generation !== displayLease.generation) return { success: false, shouldNotify: false, offerGone: true, error: "offer-closed" };
  }
  const { data: beforeReject, error: beforeError } = await supabase.auth.getSession();
  if (beforeError || beforeReject.session?.user.id !== accountId) return { success: false, shouldNotify: false, error: 'session-expired' };
  const call = () => v2
    ? callRpc(REJECT_V2_RPC, { p_booking_id: bookingId, p_booking_request_id: v2.requestId, p_offer_generation: v2.generation })
    : callRpc("reject_booking_offer", { p_booking_id: bookingId });
  let { data, error } = await boundedRequest(call).catch(() => ({ data: null, error: { message: 'network' } }));
  // Expired token race: refresh once and retry.
  if (error && /jwt|401|expired/i.test(error.message)) {
    const { error: refreshErr } = await supabase.auth.refreshSession();
    if (refreshErr) return { success: false, shouldNotify: false, error: "session-expired" };
    const { data: refreshed } = await supabase.auth.getSession();
    if (refreshed.session?.user.id !== accountId) return { success: false, shouldNotify: false, error: 'session-expired' };
    ({ data, error } = await boundedRequest(call).catch(() => ({ data: null, error: { message: 'network' } })));
  }
  const { data: afterReject } = await supabase.auth.getSession();
  if (afterReject.session?.user.id !== accountId) return { success: false, shouldNotify: false, error: 'session-expired' };

  if (error) {
    console.error("❌ Error rejecting booking:", error);
    return { success: false, shouldNotify: false, error: "network" };
  }

  const result = data as { success?: boolean; confirmed?: boolean; error?: string; should_notify?: boolean; next_tier?: number };
  if (!result?.success || !result?.confirmed) {
    const err = v2ClosedError(result?.error) ?? (result?.error || "unknown");
    const offerGone = ["offer-expired", "booking-already-accepted", "offer-closed", "request-not-found"].includes(err);
    return { success: false, shouldNotify: false, offerGone, error: err };
  }

  // Escalation belongs exclusively to the server, not this phone.
  return { success: true, shouldNotify: false };
}
