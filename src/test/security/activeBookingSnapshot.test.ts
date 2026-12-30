// @vitest-environment node
// Offline proof of docs/startup-performance-phase2-2026-12-16/001_get_my_active_booking.sql.
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { WORKER_BOOKING_COLUMNS } from "@/lib/workerBookingColumns";
import { ACTIVE_WORK_STATUSES } from "@/lib/workSafety";
import { parseActiveSnapshot } from "@/lib/activeSnapshot";
import { isBeforeScheduledDispatchWindow } from "@/lib/scheduledBookingGuards";

const dir = resolve(__dirname, "../../../docs/startup-performance-phase2-2026-12-16");
const M001 = readFileSync(`${dir}/001_get_my_active_booking.sql`, "utf8");
const RB001 = readFileSync(`${dir}/001_rollback.sql`, "utf8");
const COLS = WORKER_BOOKING_COLUMNS.split(",");
const typed: Record<string, string> = { id: "uuid primary key default gen_random_uuid()", worker_id: "uuid", created_at: "timestamptz default now()", status: "text" };

const A = "11111111-1111-4111-8111-111111111111"; const WA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "22222222-2222-4222-8222-222222222222"; const WB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOBODY = "33333333-3333-4333-8333-333333333333";
const GONE = "44444444-4444-4444-8444-444444444444"; const WGONE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

// Same shape as production: workers readable only by their own login (not deleted); bookings only by the assigned worker.
const BASE = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE workers(id uuid primary key, user_id text, deleted_at timestamptz);
CREATE TABLE bookings(${COLS.map((c) => `${c} ${typed[c] ?? "text"}`).join(", ")}, completion_otp text);
GRANT SELECT ON workers, bookings TO authenticated;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY; ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY workers_select_own ON workers FOR SELECT TO authenticated USING (user_id = (auth.uid())::text AND deleted_at IS NULL);
CREATE POLICY bookings_worker_select_assigned ON bookings FOR SELECT USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = bookings.worker_id AND (w.id = auth.uid() OR w.user_id = (auth.uid())::text)));
INSERT INTO workers VALUES ('${WA}','${A}',NULL), ('${WB}','${B}',NULL), ('${WGONE}','${GONE}', now());
`;
let db: PGlite;
async function as<T>(role: "authenticated" | "anon", uid: string | null, sql: string) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claims', '${uid ? `{"sub":"${uid}"}` : ""}', false);`);
  try { return (await db.query<T>(sql)).rows; } finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`); }
}
const snap = async (uid: string) => (await as<{ s: Record<string, unknown> }>("authenticated", uid, "SELECT public.get_my_active_booking() AS s"))[0].s;
const book = (worker: string, status: string, flat: string, at: string) =>
  db.exec(`INSERT INTO bookings(worker_id,status,flat_no,created_at,completion_otp,cust_name) VALUES ('${worker}','${status}','${flat}','${at}','987','Customer ${flat}')`);

beforeAll(async () => { db = new PGlite(); await db.exec(BASE); }, 120_000);
beforeEach(async () => { await db.exec("DELETE FROM bookings"); await db.exec(M001); }, 60_000);

describe("get_my_active_booking (start-up snapshot)", () => {
  test("documents the unchanged newer-future-assigned selection that can hide an older ongoing job", async () => {
    await book(WA, "started", "ongoing", "2026-12-16 08:00+00");
    await book(WA, "assigned", "future", "2026-12-16 09:00+00");
    await db.exec("UPDATE bookings SET scheduled_date='2026-12-17', scheduled_time='12:00:00', booking_type='scheduled' WHERE flat_no='future'");
    const b = (await snap(A)).booking as Record<string, unknown>;
    expect(b.flat_no).toBe("future");
    expect(b.status).toBe("assigned");
    expect(isBeforeScheduledDispatchWindow(b, new Date("2026-12-16T12:00:00"))).toBe(true);
    // The current Home filter therefore returns null; no selection-policy change is made here.
    expect(b.status === "assigned" && isBeforeScheduledDispatchWindow(b, new Date("2026-12-16T12:00:00")) ? null : b).toBeNull();
  });
  test("returns the caller's own worker id and newest active booking, never the completion code", async () => {
    await book(WA, "accepted", "A-1", "2026-12-16 08:00+00");
    await book(WA, "started", "A-2", "2026-12-16 09:00+00");
    await book(WA, "completed", "A-3", "2026-12-16 10:00+00");
    const s = await snap(A);
    expect(s.worker_id).toBe(WA);
    const b = s.booking as Record<string, unknown>;
    expect(b.flat_no).toBe("A-2");
    expect(b).not.toHaveProperty("completion_otp");
    expect(Object.values(b)).not.toContain("987"); // Exact OTP value, not a chance substring in a random UUID.
    expect(Object.keys(b).sort()).toEqual([...COLS].sort());
    // The app's strict reader accepts exactly this answer.
    expect(parseActiveSnapshot(s)?.booking?.flat_no).toBe("A-2");
  });

  test("another worker's booking is never returned", async () => {
    await book(WB, "accepted", "B-9", "2026-12-16 08:00+00");
    const s = await snap(A);
    expect(s).toEqual({ v: 1, worker_id: WA, booking: null });
    expect(JSON.stringify(await snap(B))).toContain("B-9");
    expect(JSON.stringify(await snap(A))).not.toContain("B-9");
  });

  test("finished, cancelled and pending bookings are not 'active'", async () => {
    for (const status of ["completed", "cancelled", "pending"]) await book(WA, status, `X-${status}`, "2026-12-16 08:00+00");
    expect((await snap(A)).booking).toBeNull();
    for (const status of ACTIVE_WORK_STATUSES) {
      await db.exec("DELETE FROM bookings"); await book(WA, status, "A-1", "2026-12-16 08:00+00");
      expect(((await snap(A)).booking as Record<string, unknown>).status).toBe(status);
    }
  });

  test("a login with no worker, or a deleted worker, gets no identity and no booking", async () => {
    await book(WGONE, "accepted", "G-1", "2026-12-16 08:00+00");
    expect(await snap(NOBODY)).toEqual({ v: 1, worker_id: null, booking: null });
    expect(await snap(GONE)).toEqual({ v: 1, worker_id: null, booking: null });
  });

  test("signed-out callers are refused", async () => {
    await expect(as("anon", null, "SELECT public.get_my_active_booking()")).rejects.toThrow(/permission denied/i);
    await expect(as("authenticated", null, "SELECT public.get_my_active_booking()")).rejects.toThrow(/not_authenticated/);
  });

  test("takes no input, runs with the caller's rights, and only signed-in users may run it", async () => {
    const rows = (await db.query<{ pronargs: number; prosecdef: boolean; provolatile: string; cfg: string[] }>(
      "SELECT pronargs, prosecdef, provolatile, proconfig AS cfg FROM pg_proc WHERE proname = 'get_my_active_booking'")).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].pronargs).toBe(0);
    expect(rows[0].prosecdef).toBe(false);
    expect(rows[0].provolatile).toBe("s");
    expect(rows[0].cfg.join()).toContain("search_path=public, pg_temp");
    const grants = (await db.query<{ a: boolean; b: boolean }>(
      "SELECT has_function_privilege('anon','public.get_my_active_booking()','execute') a, has_function_privilege('authenticated','public.get_my_active_booking()','execute') b")).rows[0];
    expect(grants).toEqual({ a: false, b: true });
  });

  test("the SQL lists exactly the app's booking columns and active statuses, and changes nothing else", () => {
    const listed = [...M001.matchAll(/\bb\.([a-z_0-9]+)/g)].map((m) => m[1]);
    const selected = new Set(listed);
    for (const c of COLS) expect(selected.has(c)).toBe(true);
    expect(selected.has("completion_otp")).toBe(false);
    expect([...selected].filter((c) => !COLS.includes(c))).toEqual([]);
    const statuses = M001.match(/b\.status IN \(([^)]+)\)/)![1].split(",").map((s) => s.trim().replace(/'/g, ""));
    expect(statuses).toEqual([...ACTIVE_WORK_STATUSES]);
    const code = M001.replace(/--.*$/gm, "");
    expect(code).not.toMatch(/\b(CREATE|ALTER|DROP)\s+(TABLE|POLICY|TRIGGER|INDEX)|\b(INSERT|UPDATE|DELETE)\b|SECURITY DEFINER/i);
  });

  test("rollback removes the function and nothing else", async () => {
    await db.exec(RB001);
    expect((await db.query("SELECT 1 FROM pg_proc WHERE proname = 'get_my_active_booking'")).rows).toHaveLength(0);
    expect((await db.query<{ n: number }>("SELECT count(*)::int n FROM workers")).rows[0].n).toBe(3);
    await db.exec(RB001); // safe to repeat
  });
});
