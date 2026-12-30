import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ calls: [] as string[], workerRow: { id: "w1" } as { id: string } | null, hold: null as null | Promise<void>, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    let cols = "";
    const q = { select: (c: string) => { cols = c; return q; }, eq: () => q,
      maybeSingle: async () => { h.calls.push(`${table}:${cols}`); if (h.hold) await h.hold; return { data: table === "workers" ? (cols === "id" ? h.workerRow : { is_available: true }) : null, error: null }; },
      then: (ok: (v: unknown) => unknown) => { h.calls.push(`${table}:${cols}`); return Promise.resolve(h.hold).then(() => ok({ data: [{ day_of_week: 1, slots: ["09:00:00"] }], error: null })); },
    }; return q;
  },
  rpc: (...a: unknown[]) => h.rpc(...a),
} }));

vi.mock("@/lib/workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async () => { h.calls.push("operational:id"); if (h.hold) await h.hold; return h.workerRow?.id ?? null; } }));
import { forgetOwnWorker, ownWorkerId, primeOwnWorkerId, readOwnWorkerStatus, readSavedSlotRows, registerOwnWorkerSource } from "@/lib/ownWorker";
import { COMMUNITY_TYPES_MAX_AGE_MS, loadCommunityTypes, warmCommunityTypes } from "@/lib/communityTypes";
import { createNotificationLanguageSync } from "@/lib/notificationLanguageSync";

beforeEach(() => { h.calls.length = 0; h.workerRow = { id: "w1" }; h.hold = null; h.rpc.mockReset(); forgetOwnWorker(); localStorage.clear(); });

describe("shared start-up reads", () => {
  it("many parts asking 'which worker am I' at once share one request", async () => {
    const ids = await Promise.all([ownWorkerId("u1"), ownWorkerId("u1"), ownWorkerId("u1"), ownWorkerId("u1")]);
    expect(ids).toEqual(["w1", "w1", "w1", "w1"]);
    expect(h.calls).toEqual(["operational:id"]);
    await ownWorkerId("u1");
    expect(h.calls).toHaveLength(1);
  });

  it("a read already in the air (profile / start-up snapshot) answers identity without another request", async () => {
    let done!: (id: string) => void;
    registerOwnWorkerSource("u1", new Promise<string>((r) => { done = r; }));
    const pending = ownWorkerId("u1");
    done("w9");
    expect(await pending).toBe("w9");
    expect(h.calls).toEqual([]);
  });

  it("one account's id is never given to another account, and logout forgets it", async () => {
    primeOwnWorkerId("u1", "w1");
    h.workerRow = { id: "w2" };
    expect(await ownWorkerId("u2")).toBe("w2");
    expect(await ownWorkerId("u1")).toBe("w1");
    forgetOwnWorker();
    h.workerRow = null;
    expect(await ownWorkerId("u1")).toBeNull();
  });

  it("'fresh' always asks the server and a missing worker is never remembered", async () => {
    primeOwnWorkerId("u1", "w1");
    h.workerRow = null;
    expect(await ownWorkerId("u1", { fresh: true })).toBeNull();
    expect(h.calls.length).toBe(1); // one operational-state RPC, no legacy fallback
    h.calls.length = 0; forgetOwnWorker();
    expect(await ownWorkerId("u1")).toBeNull();
    expect(await ownWorkerId("u1")).toBeNull();
    expect(h.calls.length).toBe(2);
  });

  it("own status and saved hours are shared only while in the air; later reads are live again", async () => {
    let release!: () => void; h.hold = new Promise<void>((r) => { release = r; });
    const all = Promise.all([readOwnWorkerStatus("w1"), readOwnWorkerStatus("w1"), readSavedSlotRows("w1"), readSavedSlotRows("w1")]);
    release();
    const [s1, s2, a1] = await all;
    expect(s1).toBe(s2);
    expect(a1.data?.[0].slots).toEqual(["09:00:00"]);
    expect(h.calls.filter((c) => c.startsWith("workers:")).length).toBe(1);
    expect(h.calls.filter((c) => c.startsWith("worker_availability:")).length).toBe(1);
    h.hold = null;
    await readOwnWorkerStatus("w1"); await readSavedSlotRows("w1");
    expect(h.calls.length).toBe(4);
  });
});

describe("community list warm-up", () => {
  it("downloads when nothing is saved, reuses a recent copy, refreshes an old one", async () => {
    h.rpc.mockResolvedValue({ data: [{ value: "green-villas", community_type: "villa" }], error: null });
    await warmCommunityTypes();
    expect(h.rpc).toHaveBeenCalledTimes(1);
    await warmCommunityTypes();
    expect(h.rpc).toHaveBeenCalledTimes(1);
    await warmCommunityTypes(Date.now() + COMMUNITY_TYPES_MAX_AGE_MS + 1);
    expect(h.rpc).toHaveBeenCalledTimes(2);
    await loadCommunityTypes();
    expect(h.rpc).toHaveBeenCalledTimes(3);
  });
});

describe("notification language", () => {
  const make = (remembered: { value: string | null }) => {
    const send = vi.fn(async () => ({ error: null }));
    let session!: (id: string | null) => void; let changed!: (l: string) => void; let lang = "hi";
    createNotificationLanguageSync({ getLanguage: () => lang, onLanguageChanged: (cb) => { changed = cb; }, onSession: (cb) => { session = cb; }, send,
      remembered: { read: () => remembered.value, write: (k) => { remembered.value = k; } } });
    return { send, session: (id: string | null) => session(id), change: (l: string) => { lang = l; changed(l); } };
  };
  it("an unchanged, already confirmed language is not sent again on the next app open; a change always is", async () => {
    const store = { value: null as string | null };
    const first = make(store); first.session("u1"); await vi.waitFor(() => expect(first.send).toHaveBeenCalledTimes(1));
    expect(store.value).toBe("u1:hi");
    const reopen = make(store); reopen.session("u1"); await Promise.resolve();
    expect(reopen.send).not.toHaveBeenCalled();
    reopen.change("te"); await vi.waitFor(() => expect(reopen.send).toHaveBeenCalledWith("te"));
    const other = make(store); other.session("u2"); await vi.waitFor(() => expect(other.send).toHaveBeenCalledTimes(1));
    reopen.session(null); expect(store.value).toBeNull();
  });
});
