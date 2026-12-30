vi.mock("@/lib/workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async () => "w1" }));
import { beforeEach, describe, it, expect, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const h = vi.hoisted(() => ({ read: vi.fn(), update: vi.fn(), listener: null as null | ((payload: Record<string, unknown>) => void), channels: 0 }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, abortSignal: () => q,
      maybeSingle: () => Promise.resolve({ data: { id: "w1" }, error: null }),
      then: (ok: (r: unknown) => unknown, fail: (e: unknown) => unknown) => h.read().then((r: {data: unknown; error: unknown}) => ok({ ...r, data: r.data ? (Array.isArray(r.data) ? r.data : [r.data]) : [] }), fail),
    }; return q;
  },
  rpc: (...args: unknown[]) => h.update(...args),
  channel: () => { h.channels += 1; const c = { on: (_event: string, _filter: unknown, cb: typeof h.listener) => { h.listener = cb; return c; }, subscribe: () => c }; return c; },
  removeChannel: vi.fn(),
} }));
vi.mock("@/lib/bookingEndRelease", () => ({ endedBookingIdFromRefetch: () => null, endedBookingIdFromUpdate: () => null, releaseNativeBookingLock: vi.fn() }));
import { useActiveJob } from "../useActiveJob";
const booking = { id: "b1", worker_id: "w1", status: "accepted", updated_at: "2026-11-12T08:00:00Z" };
beforeEach(() => { h.read.mockReset(); h.update.mockReset(); h.listener = null; h.channels = 0; localStorage.clear(); });
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
describe("shared Home booking cache", () => {
  it("native:navigate refreshes an already mounted Home after overlay acceptance", async () => {
    h.read.mockResolvedValue({ data: null, error: null });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.checked).toBe(true));
    h.read.mockResolvedValue({ data: booking, error: null });
    await act(async () => { window.dispatchEvent(new CustomEvent("native:navigate", { detail: { screen: "home", bookingId: "b1" } })); });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    hook.unmount(); client.clear();
  });
  it("returning Home instantly renders cached booking while a refresh is pending", async () => {
    h.read.mockResolvedValueOnce({ data: booking, error: null });
    const { client, wrapper } = setup();
    const first = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(first.result.current.activeJob?.id).toBe("b1"));
    first.unmount();
    h.read.mockReturnValue(new Promise(() => {}));
    const second = renderHook(() => useActiveJob("u1"), { wrapper });
    expect(second.result.current.activeJob?.id).toBe("b1");
    expect(second.result.current.loading).toBe(false);
    second.unmount(); client.clear();
  });
  it("accept, start and complete server events update the rendered card immediately", async () => {
    h.read.mockResolvedValue({ data: null, error: null });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.checked).toBe(true));
    h.read.mockResolvedValue({data: booking, error: null});
    await act(async () => { h.listener?.({ eventType: "UPDATE", new: { ...booking, completion_otp: "secret" } }); });
    await waitFor(() => expect(hook.result.current.activeJob?.status).toBe("accepted"));
    expect(hook.result.current.activeJob).not.toHaveProperty("completion_otp");
    h.read.mockResolvedValue({data: {...booking, status: "started"}, error: null});
    await act(async () => { h.listener?.({ eventType: "UPDATE", new: { ...booking, status: "started" } }); });
    await waitFor(() => expect(hook.result.current.activeJob?.status).toBe("started"));
    h.read.mockResolvedValue({data: null, error: null});
    await act(async () => { window.dispatchEvent(new CustomEvent("bookingCompleted", { detail: { bookingId: "b1" } })); });
    await waitFor(() => expect(hook.result.current.activeJob).toBeNull());
    hook.unmount(); client.clear();
  });
  it("an account switch never exposes another account's cached card", async () => {
    h.read.mockResolvedValue({ data: booking, error: null });
    const { client, wrapper } = setup();
    const hook = renderHook(({ uid }) => useActiveJob(uid), { wrapper, initialProps: { uid: "u1" } });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    h.read.mockReturnValue(new Promise(() => {}));
    hook.rerender({ uid: "u2" });
    expect(hook.result.current.activeJob).toBeNull();
    hook.unmount(); client.clear();
  });
  it("a failed live read is reported as an error with retry, never as 'no booking'", async () => {
    h.read.mockResolvedValue({ data: null, error: { message: "network" } });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.error).toBe(true), { timeout: 4000 });
    expect(hook.result.current.loading).toBe(false);
    expect(hook.result.current.checked).toBe(false);
    expect(hook.result.current.activeJob).toBeNull();
    h.read.mockResolvedValue({ data: booking, error: null });
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    expect(hook.result.current.error).toBe(false);
    hook.unmount(); client.clear();
  });
  it("reconnecting retries a failed read automatically", async () => {
    h.read.mockResolvedValue({ data: null, error: { message: "network" } });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.error).toBe(true), { timeout: 4000 });
    h.read.mockResolvedValue({ data: null, error: null });
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(hook.result.current.checked).toBe(true));
    expect(hook.result.current.error).toBe(false);
    hook.unmount(); client.clear();
  });
  it("Home and the app shell share one live channel", async () => {
    h.read.mockResolvedValue({ data: null, error: null });
    const { client, wrapper } = setup();
    const a = renderHook(() => useActiveJob("u1"), { wrapper });
    const b = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(a.result.current.checked).toBe(true));
    await waitFor(() => expect(b.result.current.checked).toBe(true));
    expect(h.channels).toBe(1);
    a.unmount(); b.unmount(); client.clear();
  });
  it("the last known worker id lets the booking read start without waiting", async () => {
    localStorage.setItem("startup_cache_v1:worker-id:u1", JSON.stringify({ v: "w1", at: Date.now() }));
    h.read.mockResolvedValue({ data: booking, error: null });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    // Older server (no combined read): the booking read is still issued straight away from the remembered id.
    await waitFor(() => expect(h.read).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    hook.unmount(); client.clear();
  });
});
