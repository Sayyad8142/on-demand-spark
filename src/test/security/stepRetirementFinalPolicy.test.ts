// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/step-counter-removal-2026-12-15/database');
const finalDir = resolve(dir, 'final');
const policy = readFileSync(resolve(finalDir, '001_final_score_policy.sql'), 'utf8');
const correction = readFileSync(resolve(finalDir, '002_final_recalculate_all_workers.sql'), 'utf8');
const connectivity = readFileSync(resolve(finalDir, '003_final_connectivity_thresholds.sql'), 'utf8');
const verification = readFileSync(resolve(finalDir, '004_final_verification.sql'), 'utf8');
const preview = readFileSync(resolve(finalDir, '000_final_read_only_preview.sql'), 'utf8');
const W = '11111111-1111-1111-1111-111111111111';
const W2 = '33333333-3333-3333-3333-333333333333';
const B = '22222222-2222-2222-2222-222222222222';
let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE workers(id uuid PRIMARY KEY, priority_score numeric, not_reached_7d int,
      admin_override_rating numeric, rating numeric DEFAULT 5, last_7_days_online_hours numeric DEFAULT 0,
      last_seen_at timestamptz DEFAULT now(), last_active_at timestamptz, last_heartbeat_at timestamptz,
      last_device_ack_at timestamptz, last_popup_ack_at timestamptz, last_acknowledged_booking_at timestamptz,
      no_ack_count int DEFAULT 0, push_deprioritized_until timestamptz,
      fcm_token text DEFAULT 'isolated-token', notification_permission_granted boolean DEFAULT true,
      reachability_status text, reachability_score int,
      last_7_days_completed_bookings int, admin_fault_7d int, acceptance_rate_7d numeric,
      total_requests_7d int, rating_bucket text, priority_score_updated_at timestamptz, score_reason text);
    CREATE TABLE ops_settings(key text PRIMARY KEY, value text);
    INSERT INTO ops_settings VALUES ('dispatch.priority_score_reachability_boost_enabled','on');
    CREATE TABLE bookings(id uuid PRIMARY KEY, worker_id uuid, user_id uuid, status text, completed_at timestamptz);
    CREATE TABLE worker_reach_events(id serial PRIMARY KEY, booking_id uuid, worker_id uuid,
      user_id uuid, reach_outcome text, source text, note text, created_at timestamptz DEFAULT now());
    CREATE TABLE worker_fault_events(worker_id uuid, created_at timestamptz DEFAULT now());
    CREATE TABLE booking_requests(worker_id uuid,status text,created_at timestamptz DEFAULT now());
    CREATE TABLE priority_late_start_penalties(worker_id uuid,booking_id uuid,points numeric,expires_at timestamptz);
    CREATE TABLE priority_late_start_history(booking_id uuid,event_type text);
    CREATE TABLE booking_worker_movement_checks(booking_id uuid PRIMARY KEY, worker_id uuid,
      checked_at timestamptz, low_movement_flag boolean, low_movement_reason text, movement_status text);
    CREATE FUNCTION _late_start_active_points(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 5 $$;
    INSERT INTO workers(id,last_heartbeat_at) VALUES ('${W}',now()),('${W2}',now());
    INSERT INTO bookings VALUES ('${B}','${W}',null,'completed',now());
    INSERT INTO priority_late_start_penalties VALUES
      ('${W}','${B}',5,now()+interval '1 day'),
      ('${W2}','44444444-4444-4444-4444-444444444444',5,now()+interval '1 day');
  `);
  await db.exec(readFileSync(resolve(dir, 'baseline/recalc_worker_priority_score_one.sql'), 'utf8'));
  await db.exec(readFileSync(resolve(dir, 'baseline/trg_auto_reach_event_from_movement.sql'), 'utf8'));
  await db.exec(`CREATE TRIGGER movement_reach AFTER INSERT OR UPDATE ON booking_worker_movement_checks
    FOR EACH ROW EXECUTE FUNCTION trg_auto_reach_event_from_movement();`);
});

afterEach(async () => { await db.close(); });

const recalc = async () => {
  await db.exec(`SELECT recalc_worker_priority_score_one('${W}'); SELECT recalc_worker_priority_score_one('${W2}');`);
};
const scores = async () => (await db.query<{ id: string; priority_score: string; not_reached_7d: number }>(
  'SELECT id,priority_score,not_reached_7d FROM workers ORDER BY id',
)).rows;
const stepEvent = () => db.exec(`INSERT INTO worker_reach_events
  (booking_id,worker_id,reach_outcome,source,note)
  VALUES ('${B}','${W}','not_reached','auto','auto-detected: Only 0 steps');`);

describe('approved combined score policy in isolated PostgreSQL', () => {
  it('preview is read-only and projects both step and heartbeat corrections for every worker', async () => {
    await stepEvent();
    await recalc();
    const before = await scores();
    expect(before.map((r) => Number(r.priority_score))).toEqual([43, 43]);
    const projected = await db.query<{
      worker_id: string; recomputed_before: string; projected_after: string;
      recent_step_events: number; heartbeat_bonus_removed: number;
    }>(preview);
    expect(projected.rows).toHaveLength(2);
    expect(projected.rows.find((r) => r.worker_id === W)).toMatchObject({
      recomputed_before: '43.00', projected_after: '40.00', recent_step_events: 1, heartbeat_bonus_removed: 8,
    });
    expect(projected.rows.find((r) => r.worker_id === W2)).toMatchObject({
      recomputed_before: '43.00', projected_after: '35.00', recent_step_events: 0, heartbeat_bonus_removed: 8,
    });
    expect((await scores()).map((r) => Number(r.priority_score))).toEqual([43, 43]);
  });

  it('retires step penalties and heartbeat bonuses while preserving other score terms', async () => {
    await stepEvent();
    await db.exec(policy);
    await recalc();
    expect((await scores()).map((r) => Number(r.priority_score))).toEqual([40, 35]);
    expect((await scores())[0].not_reached_7d).toBe(0);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(1);

    for (const age of ['0 minutes', '5 minutes', '30 minutes', '8 hours']) {
      await db.exec(`UPDATE workers SET last_heartbeat_at=now()-interval '${age}';`);
      await recalc();
      expect((await scores()).map((r) => Number(r.priority_score))).toEqual([40, 35]);
    }

    await db.exec(`UPDATE workers SET last_device_ack_at=now() WHERE id='${W2}';`);
    await recalc();
    expect(Number((await scores())[1].priority_score)).toBe(40);
    await db.exec(`INSERT INTO worker_reach_events
      (booking_id,worker_id,reach_outcome,source,note)
      VALUES ('${B}','${W}','not_reached','admin','Confirmed worker incident');`);
    await recalc();
    expect(Number((await scores())[0].priority_score)).toBe(35);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(2);
  });

  it('blocks new legacy movement penalties without deleting movement telemetry', async () => {
    await db.exec(policy);
    await db.exec(`INSERT INTO booking_worker_movement_checks VALUES
      ('${B}','${W}',now(),true,'0 steps','not_started');
      UPDATE booking_worker_movement_checks SET low_movement_flag=true;`);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(0);
    expect((await db.query('SELECT * FROM booking_worker_movement_checks')).rows).toHaveLength(1);
  });

  it('uses one all-worker correction and refuses to run before the final policy', async () => {
    await expect(db.exec(correction)).rejects.toThrow('FINAL_SCORE_POLICY_REQUIRED');
    await db.exec('ROLLBACK');
    await stepEvent();
    await db.exec(policy);
    await db.exec('UPDATE workers SET priority_score=99;');
    await db.exec(correction);
    expect((await scores()).map((r) => Number(r.priority_score))).toEqual([40, 35]);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(1);
    await db.exec(correction);
    expect((await scores()).map((r) => Number(r.priority_score))).toEqual([40, 35]);
  });

  it('fails closed on scoring drift and pins the reviewed final definition', async () => {
    await db.exec(policy);
    const fingerprints = await db.query<{ priority: string; movement: string }>(`SELECT
      md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure),'\\s+$','')) AS priority,
      md5(regexp_replace(pg_get_functiondef('public.trg_auto_reach_event_from_movement()'::regprocedure),'\\s+$','')) AS movement`);
    console.log('[final-policy-fingerprints]', fingerprints.rows[0]);
    expect(fingerprints.rows[0]).toEqual({
      priority: 'f3fcdfaf14d2b4a2e215764d1838ed8f', movement: '21d24f7ff617b572000635f3737e46f9',
    });
    await db.exec(readFileSync(resolve(dir, 'baseline/compute_worker_reachability.sql'), 'utf8'));
    await db.exec(connectivity);
    await db.exec(verification);
    const reachability = await db.query<{ fingerprint: string }>(`SELECT
      md5(regexp_replace(pg_get_functiondef('public.compute_worker_reachability(uuid)'::regprocedure),'\\s+$','')) AS fingerprint`);
    expect(reachability.rows[0].fingerprint).toBe('0d832b19c0a33f33a84afd351cfb03e8');
  });

  it('refuses to overwrite a newer Admin score definition', async () => {
    await db.exec('CREATE OR REPLACE FUNCTION recalc_worker_priority_score_one(p_worker_id uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;');
    await expect(db.exec(policy)).rejects.toThrow('STEP_RETIREMENT_BASELINE_CHANGED');
    await db.exec('ROLLBACK');
  });
});
