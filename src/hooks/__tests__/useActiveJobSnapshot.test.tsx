vi.mock("@/lib/workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async () => { if (h.directError) throw h.directError; return h.operationalId; } }));
import { beforeEach, describe, it, expect, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { WORKER_BOOKING_COLUMNS } from "@/lib/workerBookingColumns";

const W = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const h = vi.hoisted(() => ({ operationalId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as string | null, rpc: vi.fn(), tables: [] as string[], booking: null as Record<string, unknown> | null, directRows: null as Record<string, unknown>[] | null, directError: null as { code: string; message: string } | null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, abortSignal: () => q,
      then: (ok: (v: unknown) => unknown) => { h.tables.push(table); return Promise.resolve(ok({data: h.directError ? null : h.directRows ?? (h.booking ? [h.booking] : []), error: h.directError})); },
      maybeSingle: () => { h.tables.push(table); return Promise.resolve({ data: h.directError ? null : table === "workers" ? { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" } : h.booking, error: h.directError }); },
    }; return q;
  },
  rpc: (name: string) => ({ abortSignal: () => h.rpc(name) }),
  channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
  removeChannel: vi.fn(),
} }));
vi.mock("@/lib/bookingEndRelease", () => ({ endedBookingIdFromRefetch: () => null, endedBookingIdFromUpdate: () => null, releaseNativeBookingLock: vi.fn() }));
import { useActiveJob } from "../useActiveJob";
import { parseActiveSnapshot, resetActiveSnapshot, fetchActiveSnapshot } from "@/lib/activeSnapshot";
import { setStartupAccount } from "@/lib/startupSession";
import { forgetOwnWorker } from "@/lib/ownWorker";

const full = (over: Record<string, unknown>) => ({ ...Object.fromEntries(WORKER_BOOKING_COLUMNS.split(",").map((c) => [c, null])), ...over });
const booking = full({ id: "b1", worker_id: W, status: "accepted", flat_no: "A-101" });
const answer = (b: Record<string, unknown> | null, worker: string | null = W) => ({ data: { v: 1, worker_id: worker, booking: b, selection_version: 2, candidates: b ? [b] : [] }, error: null, status: 200 });
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
beforeEach(() => { h.operationalId = W; setStartupAccount(undefined); h.rpc.mockReset(); h.tables.length = 0; h.booking = null; h.directRows = null; h.directError = null; localStorage.clear(); resetActiveSnapshot(); forgetOwnWorker(); });

describe("one start-up read for identity and booking", () => {
  it("old production selection is not trusted: full fallback finds ongoing work behind a future assignment", async () => {
    const future = full({id:"future",worker_id:W,status:"assigned",scheduled_date:"2099-01-01",scheduled_time:"12:00:00"});
    const ongoing = full({id:"ongoing",worker_id:W,status:"started"});
    h.rpc.mockResolvedValue({data:{v:1,worker_id:W,booking:future},error:null,status:200});
    h.directRows=[future,ongoing];
    const {client,wrapper}=setup(); const hook=renderHook(()=>useActiveJob("u1"),{wrapper});
    await waitFor(()=>expect(hook.result.current.activeJob?.id).toBe("ongoing"));
    expect(h.tables).toEqual(["bookings"]); expect(hook.result.current.ongoingBookingIds).toEqual(["ongoing"]);
    hook.unmount();client.clear();
  });
  it("versioned server candidates show unexpected multiple ongoing bookings and completion reveals the next", async () => {
    const first=full({id:"a",worker_id:W,status:"started"});const second=full({id:"b",worker_id:W,status:"in_progress"});
    h.rpc.mockResolvedValue({data:{v:1,selection_version:2,worker_id:W,booking:first,candidates:[second,first]},error:null});
    const {client,wrapper}=setup();const hook=renderHook(()=>useActiveJob("u1"),{wrapper});
    await waitFor(()=>expect(hook.result.current.activeJob?.id).toBe("a"));
    expect(hook.result.current.ongoingBookingIds).toEqual(["a","b"]);
    h.rpc.mockResolvedValue({data:{v:1,selection_version:2,worker_id:W,booking:second,candidates:[second]},error:null});
    await act(async()=>{await hook.result.current.refetch();});
    await waitFor(()=>expect(hook.result.current.activeJob?.id).toBe("b"));
    expect(h.tables).toEqual([]);hook.unmount();client.clear();
  });
  it("a truly offline first open fails visibly instead of pausing indefinitely, then recovers online", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    h.rpc.mockResolvedValue(answer(booking));
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("a"), { wrapper });
    try {
      await waitFor(() => expect(hook.result.current.error).toBe(true));
      expect(hook.result.current.loading).toBe(false);
      expect(h.rpc).not.toHaveBeenCalled();
      online.mockReturnValue(true);
      await act(async () => { window.dispatchEvent(new Event("online")); });
      await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
      expect(h.rpc).toHaveBeenCalledTimes(1);
    } finally { online.mockRestore(); hook.unmount(); client.clear(); }
  });
  it("a late missing-function answer from A cannot disable the reader for account B", async () => {
    setStartupAccount("a");
    let release!: (value: unknown) => void;
    h.rpc.mockReturnValue(new Promise(r => { release = r; }));
    const old = fetchActiveSnapshot(undefined, "a");
    await Promise.resolve(); await Promise.resolve();
    setStartupAccount("b"); resetActiveSnapshot();
    release({ data: null, error: { code: "PGRST202" }, status: 404 });
    await expect(old).rejects.toThrow(/Obsolete/);
    h.rpc.mockResolvedValue(answer(booking));
    expect((await fetchActiveSnapshot(undefined, "b"))?.booking?.id).toBe("b1");
  });
  it("first open: a single server read gives the worker and the active booking", async () => {
    h.rpc.mockResolvedValue(answer(booking));
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    expect(h.rpc).toHaveBeenCalledTimes(1);
    expect(h.tables).toEqual([]);
    hook.unmount(); client.clear();
  });

  it("reopen with a remembered id: still one read, and Home plus app shell share it", async () => {
    h.rpc.mockResolvedValue(answer(null));
    const one = setup();
    const first = renderHook(() => useActiveJob("u1"), { wrapper: one.wrapper });
    await waitFor(() => expect(first.result.current.checked).toBe(true));
    first.unmount(); one.client.clear(); h.rpc.mockClear();
    h.rpc.mockResolvedValue(answer(booking));
    const two = setup();
    const shell = renderHook(() => useActiveJob("u1"), { wrapper: two.wrapper });
    const home = renderHook(() => useActiveJob("u1"), { wrapper: two.wrapper });
    await waitFor(() => expect(home.result.current.activeJob?.id).toBe("b1"));
    expect(shell.result.current.activeJob?.id).toBe("b1");
    expect(h.rpc).toHaveBeenCalledTimes(1);
    expect(h.tables).toEqual([]);
    shell.unmount(); home.unmount(); two.client.clear();
  });

  it("every later refresh asks the server again (never reuses the start-up answer)", async () => {
    h.rpc.mockResolvedValue(answer(null));
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.checked).toBe(true));
    expect(hook.result.current.activeJob).toBeNull();
    h.rpc.mockResolvedValue(answer(booking));
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    expect(h.rpc).toHaveBeenCalledTimes(2);
    hook.unmount(); client.clear();
  });

  it("an older server without the new read falls back to the previous direct reads", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" }, status: 404 });
    h.booking = { id: "b7", worker_id: W, status: "started" };
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b7"));
    expect(h.tables).toEqual(["bookings"]);
    expect(h.rpc).toHaveBeenCalledTimes(1); // not asked again this session
    hook.unmount(); client.clear();
  });

  it("a one-off server refusal (expired login) uses the direct reads once and does not switch the combined read off", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "PGRST301", message: "JWT expired" }, status: 401 });
    h.booking = { id: "b7", worker_id: W, status: "started" };
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b7"));
    expect(h.tables).toEqual(["bookings"]);
    h.rpc.mockClear(); h.rpc.mockResolvedValue(answer(booking));
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    expect(h.rpc).toHaveBeenCalledTimes(1);
    hook.unmount(); client.clear();
  });

  it("fallback preserves an authentication refusal instead of returning a booking", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "PGRST301", message: "JWT expired" }, status: 401 });
    h.directError = { code: "PGRST301", message: "JWT expired" };
    h.booking = booking;
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.error).toBe(true));
    expect(hook.result.current.checked).toBe(false);
    expect(hook.result.current.activeJob).toBeNull();
    expect(h.tables).toEqual([]);
    hook.unmount(); client.clear();
  });

  it("a connection failure is an error with retry, never 'no booking'", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "", message: "TypeError: Failed to fetch" }, status: 0 });
    const { client, wrapper } = setup();
    const hook = renderHook(() => useActiveJob("u1"), { wrapper });
    await waitFor(() => expect(hook.result.current.error).toBe(true));
    expect(hook.result.current.checked).toBe(false);
    expect(h.tables).toEqual([]);
    h.rpc.mockResolvedValue(answer(booking));
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.activeJob?.id).toBe("b1"));
    hook.unmount(); client.clear();
  });
});

describe("start-up answer is checked strictly", () => {
  it("accepts only the expected shape and drops anything outside the app's booking columns", () => {
    const ok = parseActiveSnapshot({ v: 1, worker_id: W, booking: { ...booking, completion_otp: "123", extra: 1 } });
    expect(ok?.workerId).toBe(W);
    expect(ok?.booking).not.toHaveProperty("completion_otp");
    expect(ok?.booking).not.toHaveProperty("extra");
    expect(parseActiveSnapshot({ v: 1, worker_id: W, booking: null })).toEqual({ workerId: W, booking: null });
    expect(parseActiveSnapshot({ v: 1, worker_id: null, booking: null })).toEqual({ workerId: null, booking: null });
  });
  it("refuses another worker's booking, finished bookings, missing columns and unknown versions", () => {
    expect(parseActiveSnapshot({ v: 1, worker_id: W, booking: { ...booking, worker_id: OTHER } })).toBeNull();
    expect(parseActiveSnapshot({ v: 1, worker_id: W, booking: { ...booking, status: "completed" } })).toBeNull();
    expect(parseActiveSnapshot({ v: 1, worker_id: W, booking: { id: "b1", worker_id: W, status: "accepted" } })).toBeNull();
    expect(parseActiveSnapshot({ v: 2, worker_id: W, booking: null })).toBeNull();
    expect(parseActiveSnapshot({ v: 1, worker_id: "not-a-uuid", booking: null })).toBeNull();
    expect(parseActiveSnapshot({ v: 1, worker_id: null, booking })).toBeNull();
    for (const bad of [null, undefined, [], "x", 1]) expect(parseActiveSnapshot(bad)).toBeNull();
  });
});

it('an old worker snapshot cannot become a newly current operational identity', async () => {
  h.operationalId = OTHER; h.rpc.mockResolvedValue(answer(booking));
  const { client, wrapper } = setup(); const hook = renderHook(() => useActiveJob('u1'), { wrapper });
  await waitFor(() => expect(hook.result.current.error).toBe(true));
  expect(hook.result.current.activeJob).toBeNull(); expect(h.tables).toEqual([]);
  hook.unmount(); client.clear();
});
