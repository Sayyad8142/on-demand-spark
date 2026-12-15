// @vitest-environment node
// Offline proof of the staged Admin completion policy (owner decision 15 Dec 2026).
// Loads the exact production function bodies saved read-only, then applies the staged migration.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/step-counter-removal-2026-12-15/admin-otp-policy');
const read = (f: string) => readFileSync(resolve(dir, f), 'utf8');
const POLICY = read('001_admin_completion_policy.sql');
const ROLLBACK = read('001_admin_completion_policy_ROLLBACK.sql');
const VERIFY = read('002_admin_completion_policy_verification.sql');
const BASELINES = ['has_role', 'is_admin', '_is_trusted_completion_caller', 'guard_booking_completion_lock',
  'start_otp_bookings_guard', 'admin_complete_booking_with_otp', 'admin_set_booking_status'];
const LIVE_FINGERPRINTS: Record<string, string> = {
  'admin_complete_booking_with_otp(uuid,text)': 'e108244677f1d77e1498d01579749083',
  'admin_set_booking_status(uuid,text,text)': 'b728fd105ff582329bc03291530c9f5b',
  'start_otp_bookings_guard()': '236c438dd470237af8afd75e9c036c64',
  'guard_booking_completion_lock()': '02dd2248dd7553f2527334025b1f85f1',
};

const ADMIN = '33333333-3333-3333-3333-333333333333';
const ADMIN2 = '55555555-5555-5555-5555-555555555555';
const WORKER = '11111111-1111-1111-1111-111111111111';
const FLAGGED = 'aaaaaaaa-0000-0000-0000-000000000001'; // Start required, never started
const STARTED = 'aaaaaaaa-0000-0000-0000-000000000002'; // Start required and verified
const LEGACY = 'aaaaaaaa-0000-0000-0000-000000000003';  // Start not required
const REASON = 'Customer confirmed by phone; worker handset failed';
let db: PGlite;

const as = async <T = Record<string, unknown>>(uid: string | null, sql: string, role = 'authenticated') => {
  const claims = JSON.stringify(uid ? { sub: uid, role } : { role });
  await db.exec(`SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return (await db.query<T>(sql)).rows; }
  finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`); }
};
const rpc = async (uid: string | null, call: string) =>
  (await as<{ r: Record<string, unknown> }>(uid, `SELECT ${call} AS r`))[0].r;
const booking = async (id: string) => (await db.query<Record<string, unknown>>(
  `SELECT status, completion_source, completed_by, otp_verified_at, started_at, completed_at FROM bookings WHERE id='${id}'`)).rows[0];
const count = async (sql: string) => Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`)).rows[0].n);
const fingerprint = async (sig: string) => (await db.query<{ fp: string }>(
  `SELECT md5(regexp_replace(pg_get_functiondef('public.${sig}'::regprocedure), '\\s+$', '')) AS fp`)).rows[0].fp;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
    CREATE TYPE app_role AS ENUM ('admin','worker','customer');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE TABLE start_otp_config(id boolean PRIMARY KEY DEFAULT true, enabled boolean NOT NULL);
    CREATE TABLE start_otp_releases(booking_id uuid PRIMARY KEY, released_by uuid, reason text);
    CREATE TABLE booking_start_otps(booking_id uuid PRIMARY KEY, issued_for_worker_id uuid NOT NULL,
      verified_at timestamptz, verified_by_worker_id uuid, attempts int NOT NULL DEFAULT 0);
    CREATE TABLE booking_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL,
      type text NOT NULL, meta jsonb, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE bookings(id uuid PRIMARY KEY, worker_id uuid, status text NOT NULL, price_inr int DEFAULT 100,
      completion_otp text, completion_source text, completed_by text, otp_verified_at timestamptz,
      completed_at timestamptz, updated_at timestamptz, confirmed_at timestamptz, cancelled_at timestamptz,
      cancel_source text, cancel_reason text, worker_collected_payment boolean NOT NULL DEFAULT false,
      start_otp_required boolean NOT NULL DEFAULT false, started_at timestamptz);
    CREATE TABLE worker_payouts(booking_id uuid UNIQUE, worker_id uuid, amount int);
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
  `);
  for (const f of BASELINES) await db.exec(read(`baseline/${f}.sql`));
  await db.exec(`
    CREATE TRIGGER aaa1_guard_booking_completion_lock BEFORE INSERT OR UPDATE ON bookings
      FOR EACH ROW EXECUTE FUNCTION guard_booking_completion_lock();
    CREATE TRIGGER aab_start_otp_bookings_guard BEFORE INSERT OR UPDATE ON bookings
      FOR EACH ROW EXECUTE FUNCTION start_otp_bookings_guard();
    -- Stand-in for whatever creates the payout: one row per completed booking, counted for duplicates.
    CREATE FUNCTION pay() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
      BEGIN INSERT INTO worker_payouts VALUES (NEW.id, NEW.worker_id, NEW.price_inr); RETURN NEW; END $$;
    CREATE TRIGGER trg_pay AFTER UPDATE ON bookings FOR EACH ROW
      WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION pay();
    INSERT INTO user_roles VALUES ('${ADMIN}','admin'), ('${ADMIN2}','admin'), ('${WORKER}','worker');
    INSERT INTO start_otp_config VALUES (true, false);
    INSERT INTO bookings(id, worker_id, status, completion_otp) VALUES ('${LEGACY}','${WORKER}','assigned','1234');
    UPDATE start_otp_config SET enabled = true;
    INSERT INTO bookings(id, worker_id, status, completion_otp) VALUES
      ('${FLAGGED}','${WORKER}','assigned','1234'), ('${STARTED}','${WORKER}','assigned','1234');
    INSERT INTO booking_start_otps(booking_id, issued_for_worker_id, attempts) VALUES ('${FLAGGED}','${WORKER}',5);
    INSERT INTO booking_start_otps VALUES ('${STARTED}','${WORKER}',now(),'${WORKER}',1);
    UPDATE bookings SET status='started' WHERE id='${STARTED}';
  `);
});
afterEach(async () => { await db.close(); });

describe('Admin completion policy — staged migration in isolated PostgreSQL', () => {
  it('the saved baselines are byte-identical to the production functions the migration guards', async () => {
    for (const [sig, fp] of Object.entries(LIVE_FINGERPRINTS)) expect(await fingerprint(sig)).toBe(fp);
    expect((await booking(FLAGGED)).started_at).toBeNull();
    expect((await booking(STARTED)).started_at).not.toBeNull();
  });

  it('reproduces the incident before the migration: Admin End OTP completes a never-started booking', async () => {
    expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${FLAGGED}','1234')`)).toEqual({ success: true });
    expect(await booking(FLAGGED)).toMatchObject({ status: 'completed', completion_source: 'otp', completed_by: 'worker', started_at: null });
  });

  it('refuses to apply when any guarded production function has changed', async () => {
    await db.exec(`CREATE OR REPLACE FUNCTION admin_set_booking_status(p_booking_id uuid, p_new_status text, p_note text DEFAULT NULL)
      RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;`);
    await expect(db.exec(POLICY)).rejects.toThrow(/ADMIN_OTP_POLICY_BASELINE_CHANGED/);
    await db.exec('ROLLBACK');
    expect(await count(`pg_class WHERE relname='admin_completion_overrides'`)).toBe(0);
  });

  describe('after the migration', () => {
    beforeEach(async () => { await db.exec(POLICY); });

    it('normal Admin End-OTP completion is refused until Start is verified — even with the correct End OTP', async () => {
      const res = await rpc(ADMIN, `admin_complete_booking_with_otp('${FLAGGED}','1234')`);
      expect(res).toMatchObject({ success: false, code: 'START_OTP_REQUIRED' });
      expect(await booking(FLAGGED)).toMatchObject({ status: 'assigned', completion_source: null, started_at: null, completed_at: null });
      expect(await count('worker_payouts')).toBe(0);
      expect(await count(`booking_start_otps WHERE booking_id='${FLAGGED}' AND verified_at IS NULL AND attempts=5`)).toBe(1);
    });

    it('normal Admin End-OTP completion works after verified Start and cannot be repeated or paid twice', async () => {
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${STARTED}','9999')`)).toMatchObject({ success: false, error: 'Incorrect OTP' });
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${STARTED}','1234')`)).toEqual({ success: true });
      expect(await booking(STARTED)).toMatchObject({ status: 'completed', completion_source: 'otp', completed_by: 'worker' });
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${STARTED}','1234')`)).toMatchObject({ success: false, error: 'Booking is already completed' });
      expect(await count(`worker_payouts WHERE booking_id='${STARTED}'`)).toBe(1);
      expect(await count(`booking_events WHERE booking_id='${STARTED}' AND type='admin_completion' AND meta->>'emergency_override'='false'`)).toBe(1);
      expect(await count('admin_completion_overrides')).toBe(0);
    });

    it('bookings that do not require Start keep completing with the End OTP exactly as before', async () => {
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${LEGACY}','1234')`)).toEqual({ success: true });
      expect(await booking(LEGACY)).toMatchObject({ status: 'completed', completion_source: 'otp', completed_by: 'worker' });
    });

    it('an audited Admin Start release still lets the normal End-OTP path complete', async () => {
      await db.exec(`INSERT INTO start_otp_releases VALUES ('${FLAGGED}','${ADMIN}','customer lost phone');
        UPDATE bookings SET start_otp_required=false WHERE id='${FLAGGED}';`);
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${FLAGGED}','1234')`)).toEqual({ success: true });
      expect((await booking(FLAGGED)).started_at).toBeNull();
    });

    it('emergency override needs an Admin, the typed confirmation and a real reason', async () => {
      await expect(rpc(WORKER, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`)).rejects.toThrow(/Admin access required/);
      await expect(rpc(null, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`, )).rejects.toThrow(/Admin access required/);
      await expect(as(null, `SELECT admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`, 'anon')).rejects.toThrow(/permission denied/);
      expect(await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','yes')`)).toMatchObject({ success: false, code: 'CONFIRMATION_REQUIRED' });
      expect(await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','${REASON}',NULL)`)).toMatchObject({ success: false, code: 'CONFIRMATION_REQUIRED' });
      expect(await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','   short   ','EMERGENCY OVERRIDE')`)).toMatchObject({ success: false, code: 'REASON_REQUIRED' });
      expect(await booking(FLAGGED)).toMatchObject({ status: 'assigned', completed_at: null });
      expect(await count('admin_completion_overrides')).toBe(0);
    });

    it('emergency override records who, when, which booking, the previous status and why — and fabricates no Start evidence', async () => {
      const res = await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','  ${REASON}  ','EMERGENCY OVERRIDE')`);
      expect(res).toMatchObject({ success: true, previous_status: 'assigned' });
      expect(await booking(FLAGGED)).toMatchObject({
        status: 'completed', completion_source: 'admin', completed_by: 'admin', otp_verified_at: null, started_at: null });
      const audit = (await db.query<Record<string, unknown>>('SELECT * FROM admin_completion_overrides')).rows;
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ booking_id: FLAGGED, admin_user_id: ADMIN, worker_id: WORKER, previous_status: 'assigned',
        start_otp_required: true, start_otp_verified: false, reason: REASON });
      expect(audit[0].created_at).toBeTruthy();
      expect(await count(`booking_start_otps WHERE booking_id='${FLAGGED}' AND verified_at IS NULL AND verified_by_worker_id IS NULL`)).toBe(1);
      expect(await count(`booking_events WHERE booking_id='${FLAGGED}' AND type='admin_completion'
        AND meta->>'emergency_override'='true' AND meta->>'admin_uid'='${ADMIN}' AND meta->>'from_status'='assigned'`)).toBe(1);
    });

    it('a second override or a later OTP completion cannot complete or pay the same booking again', async () => {
      await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`);
      expect(await rpc(ADMIN2, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`)).toMatchObject({ success: false, code: 'ALREADY_FINAL' });
      expect(await rpc(ADMIN, `admin_complete_booking_with_otp('${FLAGGED}','1234')`)).toMatchObject({ success: false });
      expect(await count('admin_completion_overrides')).toBe(1);
      expect(await count(`worker_payouts WHERE booking_id='${FLAGGED}'`)).toBe(1);
    });

    it('the old unreasoned Admin completion and direct table edits are closed', async () => {
      await expect(as(ADMIN, `SELECT admin_set_booking_status('${FLAGGED}','completed','Manual admin completion from booking detail')`))
        .rejects.toThrow(/requires the emergency override/);
      await expect(as(ADMIN, `UPDATE bookings SET status='completed', completion_source='admin', completed_by='admin', completed_at=now() WHERE id='${FLAGGED}'`))
        .rejects.toThrow(/recorded emergency override/);
      await expect(as(ADMIN, `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id='${STARTED}'`))
        .rejects.toThrow(/requires End OTP verification/);
      await expect(as(ADMIN, `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id='${FLAGGED}'`))
        .rejects.toThrow(/Start code first|End OTP verification/);
      await expect(as(ADMIN, `UPDATE bookings SET started_at=now() WHERE id='${FLAGGED}'`)).resolves.toBeDefined();
      expect((await booking(FLAGGED)).started_at).toBeNull();
      expect(await booking(STARTED)).toMatchObject({ status: 'started' });
      expect(await count('worker_payouts')).toBe(0);
    });

    it("another Admin's override record does not authorize a different Admin's direct edit", async () => {
      await db.exec(`INSERT INTO admin_completion_overrides(booking_id, admin_user_id, previous_status, start_otp_required, start_otp_verified, reason)
        VALUES ('${STARTED}','${ADMIN2}','started',true,true,'${REASON}')`);
      await expect(as(ADMIN, `UPDATE bookings SET status='completed', completion_source='admin', completed_by='admin', completed_at=now() WHERE id='${STARTED}'`))
        .rejects.toThrow(/recorded emergency override/);
    });

    it('Admin cancellation, server completion and the Worker verifier path are unchanged', async () => {
      await as(ADMIN, `SELECT admin_set_booking_status('${LEGACY}','cancelled','customer request')`);
      expect(await booking(LEGACY)).toMatchObject({ status: 'cancelled' });
      // Worker verifier runs with the service role after it has checked the End OTP.
      await as(null, `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id='${STARTED}'`, 'service_role');
      expect(await booking(STARTED)).toMatchObject({ status: 'completed', completion_source: 'otp' });
      expect(await count(`booking_events WHERE booking_id='${STARTED}'`)).toBe(0);
      // Service role still cannot skip Start on a flagged booking, exactly as before.
      await expect(as(null, `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id='${FLAGGED}'`, 'service_role'))
        .rejects.toThrow(/Start code first/);
      // Trusted server maintenance (no signed-in user) keeps the previous Admin-status behaviour.
      await db.exec(`SELECT admin_set_booking_status('${FLAGGED}','completed','server maintenance')`);
      expect(await booking(FLAGGED)).toMatchObject({ status: 'completed', completion_source: 'admin', started_at: null });
    });

    it('override history is readable by Admins only and cannot be edited or deleted', async () => {
      await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`);
      expect(await as(ADMIN2, 'SELECT id FROM admin_completion_overrides')).toHaveLength(1);
      expect(await as(WORKER, 'SELECT id FROM admin_completion_overrides')).toHaveLength(0);
      await expect(as(WORKER, `INSERT INTO admin_completion_overrides(booking_id, admin_user_id, previous_status, start_otp_required, start_otp_verified, reason)
        VALUES ('${STARTED}','${WORKER}','started',true,true,'${REASON}')`)).rejects.toThrow(/permission denied|row-level security/);
      await expect(db.exec(`UPDATE admin_completion_overrides SET reason='edited after the fact'`)).rejects.toThrow(/append-only/);
      await expect(db.exec('DELETE FROM admin_completion_overrides')).rejects.toThrow(/append-only/);
    });

    it('the read-only verification script reports every check as passed, apart from the production-only Worker verifier fingerprint', async () => {
      await db.exec(`CREATE FUNCTION _closing_otp_verify_and_complete(uuid,uuid,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;`);
      const rows = (await db.query<{ check: string; ok: boolean }>(VERIFY)).rows;
      expect(rows).toHaveLength(9);
      expect(rows.filter((r) => !r.ok).map((r) => r.check)).toEqual(['worker_verifier_untouched']);
    });

    it('rollback restores the exact previous functions and keeps the override history', async () => {
      await rpc(ADMIN, `admin_emergency_complete_booking('${FLAGGED}','${REASON}','EMERGENCY OVERRIDE')`);
      await db.exec(ROLLBACK);
      for (const [sig, fp] of Object.entries(LIVE_FINGERPRINTS)) expect(await fingerprint(sig)).toBe(fp);
      expect(await count(`pg_proc WHERE proname='admin_emergency_complete_booking'`)).toBe(0);
      expect(await count('admin_completion_overrides')).toBe(1);
    });
  });
});
