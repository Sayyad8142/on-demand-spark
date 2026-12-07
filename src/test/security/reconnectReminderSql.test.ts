// @vitest-environment node
// Offline check of the staged inactivity-reminder backend (docs/reconnect-reminder-2026-12-08).
import { beforeEach, describe, expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve(__dirname, "../../../docs/reconnect-reminder-2026-12-08");
const PRIOR = readFileSync(resolve(__dirname, "../../../supabase/migrations/20261104153250_dcc6fb73-6dff-41ed-a3cb-76fec327667c.sql"), "utf8");
const M001 = readFileSync(`${dir}/001_reconnect_reminder_lifecycle.sql`, "utf8");
const RB001 = readFileSync(`${dir}/001_rollback.sql`, "utf8");

const W = "11111111-1111-1111-1111-111111111111";
const OTHER = "44444444-4444-4444-4444-444444444444";
const BASE = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE SCHEMA cron; CREATE SCHEMA net;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE cron.job(jobid int, jobname text, active boolean);
CREATE TABLE cron.job_run_details(jobid int, status text, start_time timestamptz);
CREATE FUNCTION cron.unschedule(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE TABLE net._http_response(created timestamptz, error_msg text);
CREATE TYPE app_role AS ENUM ('admin','user');
CREATE TABLE user_roles(user_id uuid, role app_role);
CREATE FUNCTION has_role(u uuid, r app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=u AND role=r) $$;
CREATE TABLE workers(id uuid primary key, user_id text, approval_status text, is_active boolean, is_blocked boolean, blocked_until timestamptz,
  deleted_at timestamptz, fcm_token text, fcm_token_status text, fcm_token_updated_at timestamptz, last_notification_received_at timestamptz);
CREATE FUNCTION _my_worker_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT id FROM workers WHERE user_id = auth.uid()::text $$;
CREATE TABLE bookings(id uuid primary key default gen_random_uuid(), worker_id uuid, status text);
CREATE TABLE worker_availability(id uuid default gen_random_uuid(), worker_id uuid, day_of_week smallint, slots text[]);
`;
let db: PGlite;
const q = async <T,>(sql: string) => (await db.query<T>(sql)).rows;
async function asWorker<T>(sql: string, uid = W) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claims', '{"sub":"${uid}"}', false);`);
  try { return await q<T>(sql); } finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`); }
}
const NOON_IST = "2026-12-20 06:30:00+00";
async function addWorker(id = W, extra = "") {
  await db.exec(`INSERT INTO workers(id,user_id,approval_status,is_active,is_blocked,fcm_token,fcm_token_status) VALUES ('${id}','${id}','approved',true,false,'tok-${id}','active');
    INSERT INTO worker_availability(worker_id,day_of_week,slots) VALUES ('${id}',1,ARRAY['10:00:00']); ${extra}`);
}
const cands = (at = NOON_IST) => q<{ worker_id: string; action: string; reason: string | null }>(`SELECT * FROM reconnect_reminder_candidates('${at}')`);

describe("staged inactivity reminder backend", () => {
  beforeEach(async () => {
    db = new PGlite();
    await db.exec(BASE); await db.exec(PRIOR); await db.exec(M001);
    await db.exec(`UPDATE reconnect_reminder_config SET enabled=true, rollout_at='2026-12-01 00:00+00'`);
  });

  test("ships disabled with no rollout time", async () => {
    const d = new PGlite(); await d.exec(BASE); await d.exec(PRIOR); await d.exec(M001);
    expect((await d.query(`SELECT enabled, rollout_at FROM reconnect_reminder_config`)).rows[0]).toEqual({ enabled: false, rollout_at: null });
  });
  test("eligible worker in window is selected; outside 10–18 IST is not", async () => {
    await addWorker();
    expect(await cands()).toEqual([{ worker_id: W, action: "send_reminder", reason: null }]);
    expect(await cands("2026-12-20 13:00:00+00")).toEqual([]); // 18:30 IST
  });
  test("recent open, pause, blocked, pending, logged-out, no slots and active job exclude", async () => {
    await addWorker();
    const cases = [
      `UPDATE workers SET last_verified_app_open_at='2026-12-19 00:00+00'`, `UPDATE workers SET reconnect_paused_by_worker=true`,
      `UPDATE workers SET reconnect_paused_by_admin=true`, `UPDATE workers SET is_blocked=true`, `UPDATE workers SET approval_status='suspended'`,
      `UPDATE workers SET fcm_token_status='missing'`, `UPDATE worker_availability SET slots='{}'`,
      `INSERT INTO bookings(worker_id,status) VALUES ('${W}','started')`,
    ];
    for (const c of cases) {
      await db.exec("BEGIN"); await db.exec(c);
      expect(await cands(), c).toEqual([]);
      await db.exec("ROLLBACK");
    }
  });
  test("rollout grace: nobody before 72h after rollout", async () => {
    await addWorker();
    await db.exec(`UPDATE reconnect_reminder_config SET rollout_at='2026-12-18 00:00+00'`);
    expect(await cands()).toEqual([]);
  });
  test("invalid token goes to admin follow-up, deduplicated", async () => {
    await addWorker(); await db.exec(`UPDATE workers SET fcm_token_status='invalid'`);
    expect((await cands())[0]).toMatchObject({ action: "admin_followup", reason: "invalid_fcm_token" });
    await db.exec(`SELECT _reconnect_followup('${W}','invalid_fcm_token'); SELECT _reconnect_followup('${W}','invalid_fcm_token');`);
    expect(await q(`SELECT occurrences, required_action IS NOT NULL a FROM worker_reconnect_followups`)).toEqual([{ occurrences: 2, a: true }]);
  });
  test("cooldown reservation is atomic: second reserve within 72h returns null", async () => {
    await addWorker();
    const [a] = await q<{ r: string | null }>(`SELECT reserve_reconnect_reminder('${W}','fp') r`);
    const [b] = await q<{ r: string | null }>(`SELECT reserve_reconnect_reminder('${W}','fp') r`);
    expect(a.r).toBeTruthy(); expect(b.r).toBeNull();
  });
  test("device may report only its own unexpired reminder and only device steps", async () => {
    await addWorker(); await addWorker(OTHER);
    const [{ r }] = await q<{ r: string }>(`SELECT reserve_reconnect_reminder('${W}','fp') r`);
    expect((await asWorker<{ v: { success: boolean } }>(`SELECT report_reconnect_reminder_event('${r}','button_clicked') v`))[0].v.success).toBe(true);
    expect((await asWorker<{ v: { success: boolean } }>(`SELECT report_reconnect_reminder_event('${r}','button_clicked') v`, OTHER))[0].v.success).toBe(false);
    expect((await asWorker<{ v: { code: string } }>(`SELECT report_reconnect_reminder_event('${r}','fcm_accepted') v`))[0].v.code).toBe("BAD_EVENT");
  });
  test("reopen, token sync and connectivity come from server truth", async () => {
    await addWorker();
    const [{ r }] = await q<{ r: string }>(`SELECT reserve_reconnect_reminder('${W}','fp') r`);
    await db.exec(`UPDATE workers SET last_verified_app_open_at = now() + interval '1 minute'`);
    await db.exec(`UPDATE workers SET fcm_token_updated_at = now()`);
    expect((await q<{ s: string }>(`SELECT state s FROM worker_reconnect_reminders WHERE id='${r}'`))[0].s).toBe("app_reopened");
    await db.exec(`UPDATE workers SET last_notification_received_at = now() + interval '2 minutes'`);
    const [row] = await q<{ state: string; t: boolean }>(`SELECT state, token_synchronized_at IS NOT NULL t FROM worker_reconnect_reminders WHERE id='${r}'`);
    expect(row).toEqual({ state: "connectivity_verified", t: true });
  });
  test("workers cannot write reminder rows or follow-ups directly", async () => {
    await addWorker();
    await expect(asWorker(`INSERT INTO worker_reconnect_reminders(worker_id,expires_at) VALUES ('${W}', now())`)).rejects.toThrow();
    await expect(asWorker(`SELECT _reconnect_followup('${W}','missing_fcm_token')`)).rejects.toThrow();
  });
  test("rollback runs and keeps open timestamps", async () => {
    await addWorker(); await db.exec(`SELECT set_config('app.reconnect_rpc','1',false); UPDATE workers SET last_verified_app_open_at='2026-12-19 00:00+00'`);
    await db.exec(RB001);
    expect((await q<{ n: number }>(`SELECT count(*)::int n FROM workers WHERE last_verified_app_open_at IS NOT NULL`))[0].n).toBe(1);
  });
});
