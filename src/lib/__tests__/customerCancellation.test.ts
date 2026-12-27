import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const row = { current: null as Record<string, unknown> | null, fail: false };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: "uid-1" } } } }) },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => {
        if (table === "workers") return { data: { id: "w1" }, error: null };
        if (row.fail) return { data: null, error: { message: "offline" } };
        return { data: row.current, error: null };
      } }) }),
    }),
  },
}));
const dismissAlert = vi.fn();
vi.mock("@/services/bookingAlertCoordinator", () => ({ dismissAlert: (id: string) => dismissAlert(id) }));
vi.mock("@/lib/bookingEndRelease", () => ({ releaseNativeBookingLock: vi.fn() }));

import { __resetCancellationState, announceConfirmedCancellation, classifyCancellation, handleCancellationSignal, installCancellationHandling, verifyCancellationSignal, CANCELLATION_CONFIRMED_EVENT } from "@/lib/customerCancellation";

const ID = "11111111-2222-4333-8444-555555555555";
function listen() { const events: CustomEvent[] = []; const fn = (e: Event) => events.push(e as CustomEvent); window.addEventListener(CANCELLATION_CONFIRMED_EVENT, fn); return { events, stop: () => window.removeEventListener(CANCELLATION_CONFIRMED_EVENT, fn) }; }

describe("customer cancellation", () => {
  beforeEach(() => { vi.useFakeTimers(); __resetCancellationState(); row.current = null; row.fail = false; dismissAlert.mockClear(); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  it.each(["user", "admin", "system"])("confirmed %s cancellation includes the server schedule once", async cancel_source => {
    const l = listen();
    row.current = { id: ID, status: "cancelled", worker_id: "w1", cancel_source, scheduled_date: "2026-12-27", scheduled_time: "17:30:00" };
    await verifyCancellationSignal(ID, "push");
    await verifyCancellationSignal(ID, "realtime");
    expect(l.events).toHaveLength(1);
    expect(l.events[0].detail).toMatchObject({ bookingId: ID, scheduledDate: "2026-12-27", scheduledTime: "17:30:00" });
    l.stop();
  });

  it("a cancellation racing acceptance is retried, never mistaken for active work permanently", async () => {
    const l = listen();
    row.current = { id: ID, status: "accepted", worker_id: "w1" };
    await verifyCancellationSignal(ID, "race");
    expect(l.events).toHaveLength(0);
    row.current = { id: ID, status: "cancelled", worker_id: "w1" };
    await vi.advanceTimersByTimeAsync(2000);
    expect(l.events).toHaveLength(1); l.stop();
  });

  it("installed reconnect listener retries an offline hint without another push", async () => {
    const l = listen(); const stop = installCancellationHandling();
    row.fail = true;
    await verifyCancellationSignal(ID, "offline", 99);
    row.fail = false; row.current = { id: ID, status: "cancelled", worker_id: "w1" };
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(l.events).toHaveLength(1); stop(); l.stop();
  });

  it("classifies pre-start customer cancellation", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "w1", cancel_source: "user" }, "w1")).toEqual({ kind: "before_start", byCustomer: true });
  });
  it("only the Admin-confirmed cancel_source=user is a customer cancellation", () => {
    for (const src of ["customer", "user_app", "admin", "system", null]) {
      expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "w1", cancel_source: src }, "w1")).toMatchObject({ byCustomer: false });
    }
  });
  it("after Start OTP points to support", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "w1", started_at: "2026-12-09T10:00:00Z" }, "w1").kind).toBe("after_start");
  });
  it("a delayed cancel hint never removes a completed booking", () => {
    expect(classifyCancellation({ id: ID, status: "completed", worker_id: "w1" }, "w1").kind).toBe("completed");
  });
  it("another worker's booking is reassigned, not cancelled for me", () => {
    expect(classifyCancellation({ id: ID, status: "cancelled", worker_id: "w2" }, "w1").kind).toBe("reassigned");
  });

  it("a push hint dismisses the offer at once but announces only after the server confirms", async () => {
    const l = listen();
    row.current = { id: ID, status: "accepted", worker_id: "w1" };
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(0);
    row.current = { id: ID, status: "cancelled", worker_id: "w1", cancel_source: "customer" };
    handleCancellationSignal(ID, "fcm");
    expect(dismissAlert).toHaveBeenCalledWith(ID);
    await vi.waitFor(() => expect(l.events).toHaveLength(1));
    expect(l.events[0].detail).toMatchObject({ bookingId: ID, kind: "before_start", byCustomer: false });
    l.stop();
  });

  it("duplicate signals (push + realtime + native) announce once", async () => {
    const l = listen();
    row.current = { id: ID, status: "cancelled", worker_id: "w1" };
    await verifyCancellationSignal(ID, "fcm");
    announceConfirmedCancellation(row.current, "w1", "realtime");
    handleCancellationSignal(ID, "native");
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(1);
    l.stop();
  });

  it("completed booking with a late cancel hint is not announced", async () => {
    const l = listen();
    row.current = { id: ID, status: "completed", worker_id: "w1" };
    await verifyCancellationSignal(ID, "fcm");
    expect(l.events).toHaveLength(0);
    l.stop();
  });

  it("offline: nothing announced until a later read succeeds", async () => {
    const l = listen();
    row.fail = true;
    await verifyCancellationSignal(ID, "fcm", 99);
    expect(l.events).toHaveLength(0);
    row.fail = false; row.current = { id: ID, status: "cancelled", worker_id: "w1" };
    window.dispatchEvent(new Event("online"));
    await verifyCancellationSignal(ID, "retry");
    expect(l.events).toHaveLength(1);
    l.stop();
  });

  it("ignores malformed booking ids", () => {
    handleCancellationSignal("x'); alert(1)//", "native");
    expect(dismissAlert).not.toHaveBeenCalled();
  });
});
