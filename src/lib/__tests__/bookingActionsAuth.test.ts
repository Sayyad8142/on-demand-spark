vi.mock("@/lib/workerOperationalState", () => ({ readCurrentOperationalWorkerId: async () => { if (state.assignmentError) throw state.assignmentError; return "own-worker"; } }));
import { describe, it, expect, vi, beforeEach } from "vitest";

const state: {
  session: { expires_at: number; user?: { id: string } } | null;
  offer: { id: string; status: string; timeout_at: string } | null;
  readError: unknown; assignmentError: unknown; refreshResult?: unknown; table?: string;
  rpc: (name?: string, args?: unknown) => Promise<{ data: unknown; error: unknown }>;
  query?: { eq: ReturnType<typeof vi.fn> };
} = { session: null, offer: null, readError: null, assignmentError: null, rpc: async () => ({ data: null, error: null }) };
vi.mock("@/lib/bookingAck", () => ({ ackBookingDelivery: vi.fn(() => Promise.resolve()) }));
vi.mock("@/lib/scheduledBookingGuards", () => ({
  canShowWorkerBookingOffer: () => true,
  isBeforeScheduledDispatchWindow: () => false,
  logScheduledOfferDecision: () => {},
}));
vi.mock("@/integrations/supabase/client", () => {
  const q = { select: () => q, eq: vi.fn(() => q), gt: () => q, order: () => q, limit: async () => ({ data: state.offer ? [state.offer] : [], error: state.readError }), maybeSingle: async () => ({ data: state.table === "workers" ? { id: "own-worker" } : state.table === "booking_requests" ? state.offer : null, error: state.table === "booking_requests" ? state.readError : state.assignmentError ?? null }) };
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: state.session }, error: null }),
        refreshSession: vi.fn(async () => state.refreshResult ?? { error: null }),
      },
      from: (table: string) => { state.table = table; state.query = q; return q; },
      rpc: vi.fn(async (name: string, args: unknown) => state.rpc(name, args)),
      functions: { invoke: vi.fn(async () => ({})) },
    },
  };
});

import { setUpdateSnapshot } from "@/lib/updateRuntime";
import { parseUpdateAnswer } from "@/lib/updateDecision";
import { setWorkState } from "@/lib/workStateStore";
import { tryAccept, rejectBooking } from "@/lib/bookingActions";
import { supabase } from "@/integrations/supabase/client";

const future = () => Math.floor(Date.now() / 1000) + 3600;

beforeEach(() => {
  vi.clearAllMocks(); setUpdateSnapshot(null);
  state.session = { expires_at: future(), user: { id: "own-login" } };
  state.offer = { id: "own-request", status: "pending", timeout_at: new Date(Date.now() + 60_000).toISOString() };
  state.readError = null;
  state.assignmentError = null;
  state.refreshResult = undefined;
  state.rpc = async () => ({ data: { success: true, confirmed: true }, error: null });
});

describe("Worker App accept/reject identity handling", () => {
  it("fresh update recommendation never stops an authorized new Accept", async () => {
    setWorkState({ bookingLoaded: true, activeBookingStatus: null, pathname: "/home" });
    setUpdateSnapshot({ answer: parseUpdateAnswer({ decision: "force", min_build: 105, latest_build: 106 }), build: 104, checkedAt: Date.now(), storeAvailable: true });
    expect((await tryAccept("new-booking")).success).toBe(true);
    expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith("try_accept_booking", { p_booking_id: "new-booking" });
    setUpdateSnapshot(null);
    expect((await tryAccept("new-booking")).success).toBe(true);
  });
  it('server-confirmed repeated winner returns success with an explicit no-new-effects marker', async () => {
    state.rpc = async () => ({ data: { success: true, already_accepted: true }, error: null });
    expect(await tryAccept('b1')).toEqual({ success: true, alreadyAccepted: true });
  });
  it('malformed repeated-winner marker is not trusted', async () => {
    state.rpc = async () => ({ data: { success: true, already_accepted: 'true' }, error: null });
    expect(await tryAccept('b1')).toEqual({ success: true });
  });
  it('newer server read cannot extend the original accepted offer window', async () => {
    const original = new Date(Date.now() - 1).toISOString();
    expect((await tryAccept('b1', undefined, original, 'own-request')).error).toBe('offer-expired');
    expect(state.query.eq).toHaveBeenCalledWith('id', 'own-request');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('every Accept uses only try_accept_booking with the booking id, never a worker id or second endpoint', async () => {
    state.rpc = async () => ({ data: null, error: { message: 'permission denied' } });
    expect((await tryAccept('b1', 'attacker')).success).toBe(false);
    expect(supabase.rpc).toHaveBeenCalledExactlyOnceWith('try_accept_booking', { p_booking_id: 'b1' });
  });
  it('favorite-v1 closed offer in the accept answer closes instead of retrying', async () => {
    const now = new Date().toISOString();
    state.rpc = async () => ({ data: { success: false, error: 'Network hiccup', offer: { contract_version: 'favorite-v1', booking_id: 'b1', request_id: '11111111-1111-4111-8111-111111111111', offer_generation: '11111111-1111-4111-8111-111111111111', status: 'expired', favorite_state: 'cancelled', offer_state: 'closed', actionable: false, expires_at: now, server_time: now } }, error: null });
    expect((await tryAccept('b1', undefined, undefined, '11111111-1111-4111-8111-111111111111')).error).toBe('offer-closed');
  });
  it('favorite-v1 block for another booking is ignored', async () => {
    const now = new Date().toISOString();
    state.rpc = async () => ({ data: { success: false, error: 'Network hiccup', offer: { contract_version: 'favorite-v1', booking_id: 'other', request_id: '11111111-1111-4111-8111-111111111111', offer_generation: '11111111-1111-4111-8111-111111111111', status: 'expired', favorite_state: 'cancelled', offer_state: 'closed', actionable: false, expires_at: now, server_time: now } }, error: null });
    expect((await tryAccept('b1')).error).toBe('Network hiccup');
  });
  it("own-offer preflight uses verified-session RLS without trusting the caller worker", async () => {
    await tryAccept("b1", "attacker");
    expect(state.query.eq).toHaveBeenCalledWith("booking_id", "b1");
    expect(state.query.eq).not.toHaveBeenCalledWith("worker_id", "own-worker");
    expect(state.query.eq).not.toHaveBeenCalledWith("worker_id", "attacker");
  });
  it("missing own offer blocks Accept", async () => {
    state.offer = null;
    expect(await tryAccept("b1")).toEqual({ success: false, error: "not-offered" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("authoritative deadline blocks an expired Accept", async () => {
    state.offer.timeout_at = new Date(Date.now() - 1000).toISOString();
    expect((await tryAccept("b1")).error).toBe("offer-expired");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("stale original Accept: an expired tapped notification cannot accept the reopened same-request offer", async () => {
    state.offer.timeout_at = new Date(Date.now() + 60_000).toISOString(); // reopened offer is live
    expect((await tryAccept("b1", undefined, new Date(Date.now() - 1000).toISOString(), "own-request")).error).toBe("offer-expired");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("stale original Reject: expired tapped notification never reaches reject_booking_offer", async () => {
    const r = await rejectBooking("b1", undefined, new Date(Date.now() - 1000).toISOString(), "own-request");
    expect(r).toMatchObject({ success: false, offerGone: true, error: "offer-expired" });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("legitimate reopened offer: Reject from the new notification is sent", async () => {
    await rejectBooking("b1", undefined, new Date(Date.now() + 60_000).toISOString(), "own-request");
    expect(supabase.rpc).toHaveBeenCalledWith("reject_booking_offer", { p_booking_id: "b1" });
  });
  it("closed own row cannot pass preflight", async () => {
    state.offer.status = "timed_out";
    expect((await tryAccept("b1")).error).toBe("not-offered");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("read failure is retryable and never sends Accept", async () => {
    state.readError = { message: "network" };
    expect((await tryAccept("b1")).error).toBe("Unable to check offer. Please try again.");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('missing offer plus unavailable assignment recovery stays retryable rather than closing the offer', async () => {
    state.offer = null; state.assignmentError = { message: 'connection timeout' };
    expect(await tryAccept('b1')).toEqual({ success: false, error: 'Network issue. Please try again.' });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it('reject preflight outage cannot fall back to a different generation or close the popup', async () => {
    state.readError = { message: 'connection timeout' };
    expect(await rejectBooking('b1', undefined, undefined, 'own-request', { remaining: () => 30_000, generation: 1 })).toEqual({ success: false, shouldNotify: false, error: 'network' });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
  it("confirmed rejection never calls a dispatcher even when server requests escalation", async () => {
    state.rpc = async () => ({ data: { success: true, confirmed: true, should_notify: true, next_tier: 2 }, error: null });
    expect(await rejectBooking("b1")).toEqual({ success: true, shouldNotify: false });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
  it("1. own offer: sends only the booking id, never a worker id", async () => {
    const r = await tryAccept("b1", "attacker-worker-id");
    expect(r.success).toBe(true);
    expect(supabase.rpc).toHaveBeenCalledWith("try_accept_booking", { p_booking_id: "b1" });
  });

  it("2. another worker's offer: server refusal is surfaced, not success", async () => {
    state.rpc = async () => ({ data: { success: false, error: "Offer not assigned to you" }, error: null });
    expect((await tryAccept("b1")).success).toBe(false);
  });

  it("3. missing session: no request is sent", async () => {
    state.session = null;
    expect((await tryAccept("b1")).success).toBe(false);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("4/5. expiring session is refreshed before accepting", async () => {
    state.session = { expires_at: Math.floor(Date.now() / 1000) + 30, user: { id: "own-login" } };
    await tryAccept("b1");
    expect(supabase.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(supabase.rpc).toHaveBeenCalled();
  });

  it("4. failed refresh (reopened after hours, refresh token dead) blocks the request", async () => {
    state.session = { expires_at: Math.floor(Date.now() / 1000) - 7200 };
    state.refreshResult = { error: { message: "invalid refresh token" } };
    expect((await tryAccept("b1")).success).toBe(false);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("6. expired offer on reject is reported as gone, not rejected", async () => {
    state.rpc = async () => ({ data: { success: false, error: "offer-expired" }, error: null });
    const r = await rejectBooking("b1", "someone-else");
    expect(r.success).toBe(false);
    expect(r.offerGone).toBe(true);
    expect(supabase.rpc).toHaveBeenCalledWith("reject_booking_offer", { p_booking_id: "b1" });
  });

  it("9. duplicate accept: second answer from server is respected", async () => {
    let n = 0;
    state.rpc = async () => ({ data: n++ === 0 ? { success: true } : { success: false, error: "already accepted" }, error: null });
    expect((await tryAccept("b1")).success).toBe(true);
    expect((await tryAccept("b1")).success).toBe(false);
  });

  it("10. network error is reported as failure, never success", async () => {
    state.rpc = async () => ({ data: null, error: { message: "Failed to fetch" } });
    expect((await tryAccept("b1")).success).toBe(false);
    expect((await rejectBooking("b1")).success).toBe(false);
  });

  it("4. JWT expired mid-reject: refresh once and retry", async () => {
    let n = 0;
    state.rpc = async () => (n++ === 0 ? { data: null, error: { message: "JWT expired" } } : { data: { success: true, confirmed: true }, error: null });
    expect((await rejectBooking("b1")).success).toBe(true);
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
  });
});
