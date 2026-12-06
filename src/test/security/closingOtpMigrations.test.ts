// @vitest-environment node
// Offline security regression for WORKER-SECURITY-OTP-0612 (WM-LIVE-01, WM-LIVE-08).
// Runs the staged SQL in docs/security-fixes-2026-12-06/closing-otp against an in-memory
// Postgres (PGlite) that models the live bookings policies, guards and payout trigger
// (read-only from production on 2026-12-06). No network, no shared database.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

const dir = resolve(__dirname, "../../../docs/security-fixes-2026-12-06/closing-otp");
const LOCK = readFileSync(`${dir}/001_completion_lock.sql`, "utf8");
const LOCK_RB = readFileSync(`${dir}/001_completion_lock_ROLLBACK.sql`, "utf8");
const COL = readFileSync(`${dir}/002_completion_otp_column_lock.sql`, "utf8");
const COL_RB = readFileSync(`${dir}/002_completion_otp_column_lock_ROLLBACK.sql`, "utf8");

const WORKER = "11111111-1111-1111-1111-111111111111";
const CUSTOMER = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";
const OTHER = "44444444-4444-4444-4444-444444444444";
const B = "aaaaaaaa-0000-0000-0000-000000000001";

const BASE = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE user_roles(user_id uuid, role text);
CREATE TABLE workers(id uuid primary key, user_id text);
CREATE TABLE bookings(id uuid primary key, user_id uuid, worker_id uuid, status text, price_inr int,
  completion_otp text, completion_source text, completed_by text, otp_verified_at timestamptz,
  completed_at timestamptz, updated_at timestamptz, notes text);
CREATE TABLE booking_events(id bigserial, booking_id uuid not null, type text not null, meta jsonb, created_at timestamptz not null default now());
CREATE TABLE worker_payouts(booking_id uuid unique, worker_id uuid, amount int);
CREATE TABLE worker_ratings(booking_id uuid unique, worker_id uuid, user_id uuid, rating int);
CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
 $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role='admin') $$;
CREATE FUNCTION get_profile_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT auth.uid() $$;
CREATE FUNCTION guard_booking_completion_source() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF COALESCE(NEW.completion_source,'') NOT IN ('otp','admin') THEN RAISE EXCEPTION 'source'; END IF;
    IF NEW.completion_source='otp' AND (NEW.completed_by<>'worker' OR NEW.otp_verified_at IS NULL) THEN RAISE EXCEPTION 'otp'; END IF;
  END IF; RETURN NEW; END $$;
CREATE TRIGGER trg_guard_booking_completion_source BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION guard_booking_completion_source();
CREATE FUNCTION pay() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN INSERT INTO worker_payouts VALUES (NEW.id, NEW.worker_id, NEW.price_inr) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER trg_pay_a AFTER UPDATE OF status ON bookings FOR EACH ROW
 WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' AND NEW.worker_id IS NOT NULL) EXECUTE FUNCTION pay();
CREATE TRIGGER trg_pay_b AFTER UPDATE ON bookings FOR EACH ROW
 WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.worker_id IS NOT NULL) EXECUTE FUNCTION pay();
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_sel ON bookings FOR SELECT USING (user_id=get_profile_id());
CREATE POLICY wrk_sel ON bookings FOR SELECT USING (EXISTS (SELECT 1 FROM workers w WHERE w.id=bookings.worker_id AND w.user_id=auth.uid()::text));
CREATE POLICY adm_sel ON bookings FOR SELECT USING (auth.uid() IS NOT NULL AND is_admin());
CREATE POLICY adm_upd ON bookings FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL AND is_admin());
CREATE POLICY own_upd ON bookings FOR UPDATE USING (user_id=get_profile_id());
CREATE POLICY wrk_upd ON bookings FOR UPDATE USING (EXISTS (SELECT 1 FROM workers w WHERE w.id=bookings.worker_id AND w.user_id=auth.uid()::text));
GRANT SELECT ON workers, user_roles TO anon, authenticated;
GRANT SELECT, UPDATE ON bookings TO anon, authenticated;
GRANT ALL ON bookings, worker_payouts, booking_events, worker_ratings TO service_role;
CREATE FUNCTION update_booking_status(p uuid, s text) RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ UPDATE bookings SET status=s WHERE id=p $$;
GRANT EXECUTE ON FUNCTION update_booking_status(uuid,text) TO authenticated;
CREATE FUNCTION admin_complete_booking_with_otp(p uuid, o text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN IF NOT is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF (SELECT completion_otp FROM bookings WHERE id=p) <> o THEN RETURN '{"success":false}'; END IF;
 UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id=p;
 RETURN '{"success":true}'; END $$;
-- rating-to-reveal (shape of live submit_worker_rating_verified)
CREATE FUNCTION submit_worker_rating_verified(p_profile uuid, p_booking uuid, p_rating int) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE b bookings%ROWTYPE; code text;
BEGIN SELECT * INTO b FROM bookings WHERE id=p_booking;
 IF b.user_id IS DISTINCT FROM p_profile THEN RETURN '{"error":"not_your_booking"}'; END IF;
 INSERT INTO worker_ratings VALUES (b.id,b.worker_id,p_profile,p_rating) ON CONFLICT DO NOTHING;
 IF b.status IN ('started','in_progress') AND b.otp_verified_at IS NULL THEN code := b.completion_otp; END IF;
 RETURN jsonb_build_object('ok',true,'completion_otp',code); END $$;
GRANT EXECUTE ON FUNCTION submit_worker_rating_verified(uuid,uuid,int), admin_complete_booking_with_otp(uuid,text) TO authenticated;
INSERT INTO workers VALUES ('${WORKER}', '${WORKER}'), ('${OTHER}', '${OTHER}');
INSERT INTO user_roles VALUES ('${ADMIN}','admin');
INSERT INTO bookings(id,user_id,worker_id,status,price_inr,completion_otp) VALUES ('${B}','${CUSTOMER}','${WORKER}','started',400,'1234');
`;

const FORGE = `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now() WHERE id='${B}'`;
// Exactly what complete-booking-with-otp (service_role) does after verifying the OTP.
const EDGE_COMPLETE = `UPDATE bookings SET status='completed', completed_at=now(), completed_by='worker', completion_source='otp', otp_verified_at=now()
  WHERE id='${B}' AND worker_id='${WORKER}' AND status IN ('assigned','accepted','on_the_way','started') RETURNING id`;

let db: PGlite;
type Role = "anon" | "authenticated" | "service_role";
async function as<T = Record<string, unknown>>(role: Role, sub: string | null, sql: string) {
  const claims = JSON.stringify(sub ? { role, sub } : { role });
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return await db.query<T>(sql); } finally { await db.exec("RESET ROLE; SELECT set_config('request.jwt.claims','',false);"); }
}
const status = async () => (await db.query<{ status: string }>(`SELECT status FROM bookings WHERE id='${B}'`)).rows[0].status;
const payouts = async () => (await db.query<{ n: number }>(`SELECT count(*)::int n FROM worker_payouts`)).rows[0].n;

async function setup(...sql: string[]) {
  db = new PGlite();
  await db.exec(BASE);
  for (const s of sql) await db.exec(s);
}

describe("live model without the fix (proves both gaps)", () => {
  beforeEach(() => setup());
  test("assigned worker can forge OTP completion and a payout", async () => {
    await as("authenticated", WORKER, FORGE);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
  });
  test("assigned worker can read the customer's Closing OTP", async () => {
    const r = await as<{ completion_otp: string }>("authenticated", WORKER, `SELECT completion_otp FROM bookings WHERE id='${B}'`);
    expect(r.rows[0].completion_otp).toBe("1234");
  });
});

describe("WM-LIVE-01 completion lock", () => {
  beforeEach(() => setup(LOCK));
  test("worker cannot complete directly; no earnings", async () => {
    await expect(as("authenticated", WORKER, FORGE)).rejects.toThrow(/End OTP/);
    expect(await status()).toBe("started");
    expect(await payouts()).toBe(0);
  });
  test("customer cannot complete directly; no earnings", async () => {
    await expect(as("authenticated", CUSTOMER, FORGE)).rejects.toThrow(/End OTP/);
    expect(await payouts()).toBe(0);
  });
  test("worker cannot fabricate verification evidence without completing", async () => {
    await expect(as("authenticated", WORKER, `UPDATE bookings SET otp_verified_at=now() WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
    await expect(as("authenticated", WORKER, `UPDATE bookings SET completion_source='otp', completed_by='worker' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
  });
  test("worker or customer cannot overwrite the Closing OTP", async () => {
    await expect(as("authenticated", WORKER, `UPDATE bookings SET completion_otp='0000' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
    await expect(as("authenticated", CUSTOMER, `UPDATE bookings SET completion_otp='0000' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
  });
  test("legacy update_booking_status cannot be called by app logins", async () => {
    await expect(as("authenticated", WORKER, `SELECT update_booking_status('${B}','completed')`)).rejects.toThrow(/permission denied/);
    expect(await payouts()).toBe(0);
  });
  test("ordinary worker edits still work", async () => {
    await as("authenticated", WORKER, `UPDATE bookings SET notes='arrived' WHERE id='${B}'`);
    expect((await db.query<{ notes: string }>(`SELECT notes FROM bookings`)).rows[0].notes).toBe("arrived");
  });
  test("server OTP verification completes once; repeats create no second earning", async () => {
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(1);
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(0);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
  });
  test("completed booking cannot be re-opened to earn twice", async () => {
    await as("service_role", null, EDGE_COMPLETE);
    await expect(as("authenticated", WORKER, `UPDATE bookings SET status='started' WHERE id='${B}'`)).rejects.toThrow(/re-opened/);
    expect(await payouts()).toBe(1);
  });
  test("admin OTP completion still works and is audit-logged", async () => {
    await as("authenticated", ADMIN, `SELECT admin_complete_booking_with_otp('${B}','1234')`);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
    const ev = await db.query<{ type: string; meta: { admin_uid: string } }>(`SELECT type, meta FROM booking_events`);
    expect(ev.rows[0].type).toBe("admin_completion");
    expect(ev.rows[0].meta.admin_uid).toBe(ADMIN);
  });
  test("admin RPC refuses workers", async () => {
    await expect(as("authenticated", WORKER, `SELECT admin_complete_booking_with_otp('${B}','1234')`)).rejects.toThrow(/Admin access/);
  });
  test("admin direct completion still works", async () => {
    await as("authenticated", ADMIN, `UPDATE bookings SET status='completed', completion_source='admin', completed_by='admin' WHERE id='${B}'`);
    expect(await status()).toBe("completed");
  });
  test("other worker and anon cannot complete", async () => {
    expect((await as("authenticated", OTHER, `${FORGE} RETURNING id`)).rows.length).toBe(0);
    await as("anon", null, FORGE).catch(() => undefined);
    expect(await status()).toBe("started");
    expect(await payouts()).toBe(0);
  });
  test("rollback restores the previous behaviour", async () => {
    await db.exec(LOCK_RB);
    await as("authenticated", WORKER, FORGE);
    expect(await status()).toBe("completed");
  });
});

describe("WM-LIVE-08 Closing OTP column lock", () => {
  beforeEach(() => setup(LOCK, COL));
  test("assigned worker cannot read completion_otp, even with select *", async () => {
    await expect(as("authenticated", WORKER, `SELECT completion_otp FROM bookings`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", WORKER, `SELECT * FROM bookings`)).rejects.toThrow(/permission denied/);
  });
  test("anon cannot read completion_otp", async () => {
    await expect(as("anon", null, `SELECT completion_otp FROM bookings`)).rejects.toThrow(/permission denied/);
  });
  test("worker still reads the other booking columns", async () => {
    const r = await as<{ status: string }>("authenticated", WORKER, `SELECT id, status, otp_verified_at FROM bookings`);
    expect(r.rows[0].status).toBe("started");
  });
  test("customer rating-to-reveal still returns the code", async () => {
    const r = await as<{ j: { completion_otp: string } }>("authenticated", CUSTOMER, `SELECT submit_worker_rating_verified('${CUSTOMER}','${B}',5) j`);
    expect(r.rows[0].j.completion_otp).toBe("1234");
  });
  test("worker cannot use rating-to-reveal for someone else's booking", async () => {
    const r = await as<{ j: { error: string } }>("authenticated", WORKER, `SELECT submit_worker_rating_verified('${WORKER}','${B}',5) j`);
    expect(r.rows[0].j.error).toBe("not_your_booking");
  });
  test("admin reads the code through the admin RPC; workers are refused", async () => {
    const r = await as<{ c: string }>("authenticated", ADMIN, `SELECT admin_get_booking_completion_otp('${B}') c`);
    expect(r.rows[0].c).toBe("1234");
    await expect(as("authenticated", WORKER, `SELECT admin_get_booking_completion_otp('${B}')`)).rejects.toThrow(/Admin access/);
  });
  test("server verification still completes (service_role keeps full access)", async () => {
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(1);
    expect(await payouts()).toBe(1);
  });
  test("rollback restores table-wide read", async () => {
    await db.exec(COL_RB);
    const r = await as<{ completion_otp: string }>("authenticated", WORKER, `SELECT completion_otp FROM bookings`);
    expect(r.rows[0].completion_otp).toBe("1234");
  });
});
