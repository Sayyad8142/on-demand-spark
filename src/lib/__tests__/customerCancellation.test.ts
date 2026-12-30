import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const row = { current: null as Record<string, unknown> | null, fail: false, list: [] as Record<string, unknown>[] };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: "uid-1" } } } }) },
    rpc: async (name: string) => {
      if (row.fail) return { data: null, error: { message: "offline" } };
      if (name === "get_my_booking_cancellations") return { data: row.list, error: null };
      return { data: row.current?.status === "cancelled" ? { cancellation_event_id: "22222222-2222-4222-8222-222222222222", cancelled_at: "2026-12-27T17:30:00Z", ownership_source: "cancellation_snapshot", started: false, ...row.current } : null, error: null };
    },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => {
        if (table === "workers") return { data: { id: "33333333-3333-4333-8333-333333333333" }, error: null };
        if (row.fail) return { data: null, error: { message: "offline" } };
        return { data: row.current, error: null };
      } }) }),
    }),
  },
}));
vi.mock('@/lib/workerOperationalState', () => ({ readCurrentOperationalWorkerId: async () => '33333333-3333-4333-8333-333333333333' }));
const dismissAlert = vi.fn();
vi.mock("@/services/bookingAlertCoordinator", () => ({ dismissAlert: (id: string) => dismissAlert(id) }));
vi.mock("@/lib/bookingEndRelease", () => ({ releaseNativeBookingLock: vi.fn() }));

import { __resetCancellationState, announceConfirmedCancellation, classifyCancellation, handleCancellationSignal, installCancellationHandling, verifyCancellationSignal, CANCELLATION_CONFIRMED_EVENT, recoverCancellations, parseCancellationSnapshot } from "@/lib/customerCancellation";

const ID = "11111111-2222-4333-8444-555555555555";
function listen() { const events: CustomEvent[] = []; const fn = (e: Event) => events.push(e as CustomEvent); window.addEventListener(CANCELLATION_CONFIRMED_EVENT, fn); return { events, stop: () => window.removeEventListener(CANCELLATION_CONFIRMED_EVENT, fn) }; }

describe("customer cancellation", () => {
  beforeEach(() => { vi.useFakeTimers(); __resetCancellationState(); row.current = null; row.fail = false; row.list = []; dismissAlert.mockClear(); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  it.each(["user", "admin", "system"])("confirmed %s cancellation includes the server schedule once", async cancel_source => {
    const l = listen();
    row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancel_source, scheduled_date: "2026-12-27", scheduled_time: "17:30:00" };
    await verifyCancellationSignal(ID, "push");
    await verifyCancellationSignal(ID, "realtime");
    expect(l.events).toHaveLength(1);
    expect(l.events[0].detail).toMatchObject({ bookingId: ID, scheduledDate: "2026-12-27", scheduledTime: "17:30:00" });
    l.stop();
  });

  it("a cancellation racing acceptance is retried, never mistaken for active work permanently", async () => {
    const l = listen();
    row.current = { id: ID, status: "accepted", worker_id: "33333333-3333-4333-8333-333333333333" };
    await verifyCancellationSignal(ID, "race");
    expect(l.events).toHaveLength(0);
    row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333" };
    await vi.advanceTimersByTimeAsync(2000);
    expect(l.events).toHaveLength(1); l.stop();
  });

  it("installed reconnect listener retries an offline hint without another push", async () => {
    const l = listen(); const stop = installCancellationHandling();
    row.fail = true;
    await verifyCancellationSignal(ID, "offline", 99);
    row.fail = false; row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333" };
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(l.events).toHaveLength(1); stop(); l.stop();
  });

  it("classifies pre-start customer cancellation", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancel_source: "user" }, "33333333-3333-4333-8333-333333333333")).toEqual({ kind: "before_start", byCustomer: true });
  });
  it("only the Admin-confirmed cancel_source=user is a customer cancellation", () => {
    for (const src of ["customer", "user_app", "admin", "system", null]) {
      expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancel_source: src }, "33333333-3333-4333-8333-333333333333")).toMatchObject({ byCustomer: false });
    }
  });
  it("after Start OTP points to support", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", started_at: "2026-12-09T10:00:00Z" }, "33333333-3333-4333-8333-333333333333").kind).toBe("after_start");
  });
  it("a delayed cancel hint never removes a completed booking", () => {
    expect(classifyCancellation({ id: ID, status: "completed", worker_id: "33333333-3333-4333-8333-333333333333" }, "33333333-3333-4333-8333-333333333333").kind).toBe("completed");
  });
  it("another worker's booking is reassigned, not cancelled for me", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "w2" }, "33333333-3333-4333-8333-333333333333").kind).toBe("reassigned");
  });

  it("a push hint dismisses the offer at once but announces only after the server confirms", async () => {
    const l = listen();
    row.current = { id: ID, status: "accepted", worker_id: "33333333-3333-4333-8333-333333333333" };
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(0);
    row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancel_source: "customer" };
    handleCancellationSignal(ID, "fcm");
    expect(dismissAlert).toHaveBeenCalledWith(ID);
    await vi.waitFor(() => expect(l.events).toHaveLength(1));
    expect(l.events[0].detail).toMatchObject({ bookingId: ID, kind: "before_start", byCustomer: false });
    l.stop();
  });

  it("duplicate signals (push + realtime + native) announce once", async () => {
    const l = listen();
    row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333" };
    await verifyCancellationSignal(ID, "fcm");
    announceConfirmedCancellation(row.current, "33333333-3333-4333-8333-333333333333", "realtime");
    handleCancellationSignal(ID, "native");
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(1);
    l.stop();
  });

  it("completed booking with a late cancel hint is not announced", async () => {
    const l = listen();
    row.current = { id: ID, status: "completed", worker_id: "33333333-3333-4333-8333-333333333333" };
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(0);
    l.stop();
  });

  it("offline: nothing announced until a later read succeeds", async () => {
    const l = listen();
    row.fail = true;
    await verifyCancellationSignal(ID, "fcm", 99);
    expect(l.events).toHaveLength(0);
    row.fail = false; row.current = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333" };
    window.dispatchEvent(new Event("online"));
    await verifyCancellationSignal(ID, "retry");
    expect(l.events).toHaveLength(1);
    l.stop();
  });

  it("null confirmation never clears work as reassigned", async () => {
    const reassigned = vi.fn(); window.addEventListener("bookingReassigned", reassigned);
    await verifyCancellationSignal(ID, "null", 99);
    expect(reassigned).not.toHaveBeenCalled(); window.removeEventListener("bookingReassigned", reassigned);
  });
  it("recovers a cancellation without a received push, using immutable ownership", async () => {
    const l = listen();
    row.list = [{ id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancellation_event_id: "22222222-2222-4222-8222-222222222222", cancelled_at: "2026-12-27T17:30:00Z", ownership_source: "cancellation_snapshot", started: true }];
    await recoverCancellations(); await recoverCancellations();
    expect(l.events).toHaveLength(1); expect(l.events[0].detail.kind).toBe("after_start"); l.stop();
  });
  it("rejects table-shaped and missing immutable-event responses", () => {
    expect(parseCancellationSnapshot([{ id: ID }])).toBeNull();
    expect(parseCancellationSnapshot({ id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333" })).toBeNull();
  });
  it("deduplicates by account and immutable event, not a cached booking ID", () => {
    const l = listen();
    const snapshot = { id: ID, status: "cancelled", worker_id: "33333333-3333-4333-8333-333333333333", cancellation_event_id: "22222222-2222-4222-8222-222222222222", ownership_source: "cancellation_snapshot", started: false };
    expect(announceConfirmedCancellation(snapshot, snapshot.worker_id, "test", "account-one")).toBe(true);
    expect(announceConfirmedCancellation(snapshot, snapshot.worker_id, "test", "account-one")).toBe(false);
    expect(announceConfirmedCancellation(snapshot, snapshot.worker_id, "test", "account-two")).toBe(true);
    expect(l.events).toHaveLength(2); l.stop();
  });
  it("ignores malformed booking ids", () => {
    handleCancellationSignal("x'); alert(1)//", "native");
    expect(dismissAlert).not.toHaveBeenCalled();
  });
});
