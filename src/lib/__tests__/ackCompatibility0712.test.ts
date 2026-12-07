// Admin Worker Notification Backend Compatibility Audit, 7 Dec 2026.
import { describe, it, expect, vi, beforeEach } from "vitest";

const invoke = vi.fn();
const getSession = vi.fn();
const refreshSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...a: unknown[]) => invoke(...a) },
    auth: {
      getSession: (...a: unknown[]) => getSession(...a),
      refreshSession: (...a: unknown[]) => refreshSession(...a),
      getUser: vi.fn(async () => ({ data: { user: null } })),
    },
    from: vi.fn(),
  },
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "android", isNativePlatform: () => true } }));
vi.mock("@/config/version", () => ({ CURRENT_VERSION_NAME: "test", CURRENT_VERSION_CODE: 1 }));

import { ackBookingDelivery, flushPendingAcks, pendingAckCount, resetAckCache, sessionFallbackBody, MAX_PENDING_ACK_ATTEMPTS } from "@/lib/bookingAck";

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "");
const jwt = (expSec: number) => `h.${b64({ exp: expSec, sub: "u1" })}.s`;
const now = () => Math.floor(Date.now() / 1000);
const LOGIN = jwt(now() + 3600);
const TOKEN = jwt(now() + 120);
const httpErr = (status: number, reason: string) => ({ data: null, error: { message: reason, context: { status } } });
const ok = { data: { ok: true }, error: null };
const session = (t: string | null) => ({ data: { session: t ? { access_token: t, user: { id: "u1" } } : null } });
const bodies = () => invoke.mock.calls.map((c) => (c[1] as any).body);

beforeEach(() => {
  invoke.mockReset(); getSession.mockReset(); refreshSession.mockReset(); resetAckCache();
  getSession.mockResolvedValue(session(LOGIN));
});

describe("expired / invalid ACK token → one session fallback", () => {
  it("401 invalid_or_expired_ack_token then session success: same ids/event, no ack_token, recorded", async () => {
    invoke.mockResolvedValueOnce(httpErr(401, "invalid_or_expired_ack_token")).mockResolvedValue(ok);
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: TOKEN });
    const [first, second] = bodies();
    expect(first.ack_token).toBe(TOKEN);
    expect("ack_token" in second).toBe(false);
    expect("worker_id" in second).toBe(false);
    expect(second).toEqual(sessionFallbackBody(first));
    expect([second.booking_id, second.booking_request_id, second.event_type]).toEqual(["b1", "r1", "push_received"]);
    expect(pendingAckCount()).toBe(0);
  });
  it("token already expired locally: goes straight to the login, never sends the token", async () => {
    invoke.mockResolvedValue(ok);
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "popup_shown", ackToken: jwt(now() - 5) });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect("ack_token" in bodies()[0]).toBe(false);
  });
  it("expired worker session: no fallback request, observation kept for later", async () => {
    getSession.mockResolvedValue(session(jwt(now() - 10)));
    refreshSession.mockResolvedValue({ data: { session: null }, error: { message: "dead" } });
    invoke.mockResolvedValue(httpErr(401, "invalid_or_expired_ack_token"));
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: TOKEN });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(pendingAckCount()).toBe(1);
  });
});

describe("terminal answers stop retrying", () => {
  for (const reason of ["worker_mismatch", "token_offer_mismatch", "worker_unresolved"]) {
    it(`403 ${reason}: one request, no fallback, dropped`, async () => {
      invoke.mockResolvedValue(httpErr(403, reason));
      await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: TOKEN });
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(pendingAckCount()).toBe(0);
      await flushPendingAcks();
      expect(invoke).toHaveBeenCalledTimes(1);
    });
  }
  it("200 skipped request_not_found is terminal and NOT recorded as delivered (a later send still goes out)", async () => {
    invoke.mockResolvedValue({ data: { ok: true, skipped: true, reason: "request_not_found" }, error: null });
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: TOKEN });
    expect(pendingAckCount()).toBe(0);
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: TOKEN });
    expect(invoke).toHaveBeenCalledTimes(2); // not cached as delivered
  });
});

describe("bounded durable retry", () => {
  for (const status of [408, 429, 503]) {
    it(`HTTP ${status} stays queued`, async () => {
      invoke.mockResolvedValue(httpErr(status, "temporary"));
      await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "popup_shown", ackToken: TOKEN });
      expect(pendingAckCount()).toBe(1);
    });
  }
  it("network failure is retried but capped, never infinite", async () => {
    invoke.mockRejectedValue(new Error("offline"));
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "popup_shown", ackToken: TOKEN });
    for (let i = 0; i < MAX_PENDING_ACK_ATTEMPTS + 3; i++) await flushPendingAcks();
    expect(invoke).toHaveBeenCalledTimes(MAX_PENDING_ACK_ATTEMPTS);
    expect(pendingAckCount()).toBe(0);
  });
  it("durable ACK after offer expiry: delivery confirmation replays via login without the expired token", async () => {
    const shortToken = jwt(now() + 1);
    invoke.mockRejectedValueOnce(new Error("offline"));
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "push_received", ackToken: shortToken });
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 5_000);
    invoke.mockResolvedValue(ok);
    await flushPendingAcks();
    vi.useRealTimers();
    expect(invoke).toHaveBeenCalledTimes(2);
    expect("ack_token" in bodies()[1]).toBe(false);
    expect(pendingAckCount()).toBe(0);
  });
  it("Accept tap with an expired token is never re-sent (no session fallback for taps)", async () => {
    invoke.mockResolvedValue(httpErr(401, "invalid_or_expired_ack_token"));
    await ackBookingDelivery({ bookingId: "b1", bookingRequestId: "r1", event: "accept_tapped", ackToken: TOKEN });
    await flushPendingAcks();
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});

describe("same-booking retry (same request id, fresh token, new expiry)", () => {
  const original = { bookingId: "b1", bookingRequestId: "r1", timeoutAt: new Date(Date.now() + 30_000).toISOString(), ackToken: jwt(now() + 60) };
  const retry = { bookingId: "b1", bookingRequestId: "r1", timeoutAt: new Date(Date.now() + 90_000).toISOString(), ackToken: jwt(now() + 150) };
  it("an original-offer ACK does not count as receipt of the retry: the retry is sent separately", async () => {
    invoke.mockResolvedValue(ok);
    await ackBookingDelivery({ ...original, event: "push_received" });
    await ackBookingDelivery({ ...retry, event: "push_received" });
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(bodies()[1].ack_token).toBe(retry.ackToken);
  });
  it("exact duplicate of the same offer generation is suppressed", async () => {
    invoke.mockResolvedValue(ok);
    await ackBookingDelivery({ ...retry, event: "push_received" });
    await ackBookingDelivery({ ...retry, event: "push_received" });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
