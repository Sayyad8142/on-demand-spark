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
import { selectActiveBooking } from "@/lib/activeBookingSelection";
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
const staged = readFileSync(resolve(__dirname, "../../../docs/active-booking-selection-2026-12-17/001_selection.sql"), "utf8");
const rollback = readFileSync(resolve(__dirname, "../../../docs/active-booking-selection-2026-12-17/ROLLBACK.sql"), "utf8");
beforeEach(async () => { await db.exec("DELETE FROM bookings"); await db.exec(M001); await db.exec(staged); }, 60_000);

describe("approved priority selection (staged server)", () => {
  test("server and fallback preserve the rounded ten-minute IST boundary", async () => {
    await book(WA,"assigned","boundary","2026-12-16 08:00+00");
    for (const seconds of [629, 631]) {
      await db.exec(`UPDATE bookings SET scheduled_date=((statement_timestamp() AT TIME ZONE 'Asia/Kolkata') + interval '${seconds} seconds')::date::text, scheduled_time=((statement_timestamp() AT TIME ZONE 'Asia/Kolkata') + interval '${seconds} seconds')::time::text`);
      const s=await snap(A); const candidates=s.candidates as unknown as import("@/lib/activeBookingSelection").SelectionRow[];
      const expected=seconds===629;
      expect(s.booking !== null).toBe(expected);
      expect(selectActiveBooking(candidates,WA) !== null).toBe(expected);
    }
  });
  test("ongoing outranks newer future and newly assigned work; safe full candidates match fallback", async () => {
    await book(WA,"started","ongoing","2026-12-16 08:00+00");
    await book(WA,"assigned","new","2026-12-16 09:00+00");
    await book(WA,"assigned","future","2026-12-16 10:00+00");
    await db.exec("UPDATE bookings SET scheduled_date='2099-01-01', scheduled_time='12:00:00' WHERE flat_no='future'");
    const s=await snap(A); const p=parseActiveSnapshot(s)!;
    expect(p.booking?.flat_no).toBe("ongoing");
    expect((s.booking as Record<string, unknown>).flat_no).toBe("ongoing");
    expect(selectActiveBooking(p.candidates as unknown as import("@/lib/activeBookingSelection").SelectionRow[],WA)?.id).toBe(p.booking?.id);
    // The OTP field/value must be absent; random UUIDs may legitimately contain 987.
    const rows = [s.booking, ...(s.candidates as Record<string, unknown>[])];
    for (const row of rows) {
      expect(row).not.toHaveProperty("completion_otp");
      expect(Object.values(row as Record<string, unknown>)).not.toContain("987");
    }
  });
  test("future-only rows remain candidates, never active", async () => {
    await book(WA,"assigned","future1","2026-12-16 08:00+00");
    await book(WA,"assigned","future2","2026-12-16 09:00+00");
    await db.exec("UPDATE bookings SET scheduled_date='2099-01-01', scheduled_time='12:00:00'");
    const s=await snap(A); expect(s.booking).toBeNull();
    expect(parseActiveSnapshot(s)?.booking).toBeNull(); expect((s.candidates as unknown[]).length).toBe(2);
  });
  test("multiple started rows remain visible; stable ID tie-break; ending current selects next", async () => {
    await book(WA,"started","one","2026-12-16 08:00+00");
    await book(WA,"in_progress","two","2026-12-16 08:00+00");
    const s=await snap(A); const ids=(s.candidates as {id:string}[]).map(b=>b.id).sort();
    expect((s.booking as {id:string}).id).toBe(ids[0]);
    await db.exec(`UPDATE bookings SET status='completed' WHERE id='${ids[0]}'`);
    expect((await snap(A)).booking).toMatchObject({id:ids[1]});
    await db.exec(`UPDATE bookings SET status='cancelled' WHERE id='${ids[1]}'`);
    expect((await snap(A)).booking).toBeNull();
  });
  test("own worker only; deleted and unauthorized accounts reveal nothing", async () => {
    await book(WB,"started","other","2026-12-16 08:00+00");
    await book(WGONE,"started","gone","2026-12-16 08:00+00");
    expect(parseActiveSnapshot(await snap(A))?.candidates).toEqual([]);
    expect((await snap(GONE)).worker_id).toBeNull(); expect((await snap(NOBODY)).worker_id).toBeNull();
    await expect(as("anon",null,"SELECT public.get_my_active_booking()")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated",null,"SELECT public.get_my_active_booking()")).rejects.toThrow(/not_authenticated/);
  });
  test("legacy parser accepts the extra fields; rollback restores old selection", async () => {
    await book(WA,"started","one","2026-12-16 08:00+00");
    await book(WA,"assigned","two","2026-12-16 09:00+00");
    const s=await snap(A); expect(s.v).toBe(1); expect(s.booking).toMatchObject({flat_no:"one"});
    await db.exec(rollback); expect((await snap(A)).booking).toMatchObject({flat_no:"two"});
  });
  test("preserves invoker rights, no parameters, restricted grants and only safe columns",async()=>{
    const metadata=(await db.query<{pronargs:number;prosecdef:boolean;provolatile:string}>("SELECT pronargs,prosecdef,provolatile FROM pg_proc WHERE proname='get_my_active_booking'")).rows[0];
    expect(metadata).toEqual({pronargs:0,prosecdef:false,provolatile:"s"});
    const grants=(await db.query<{anon:boolean;own:boolean}>("SELECT has_function_privilege('anon','public.get_my_active_booking()','execute') AS anon,has_function_privilege('authenticated','public.get_my_active_booking()','execute') AS own")).rows[0];
    expect(grants).toEqual({anon:false,own:true});
    await book(WA,"started","safe","2026-12-16 08:00+00");
    const s=await snap(A);for(const b of s.candidates as Record<string,unknown>[]) expect(Object.keys(b).sort()).toEqual([...COLS].sort());
    expect(staged.replace(/--.*$/gm,"")).not.toMatch(/\b(CREATE|ALTER|DROP)\s+(TABLE|POLICY|TRIGGER|INDEX)|\b(INSERT|UPDATE|DELETE)\b|SECURITY DEFINER/i);
  });
});
