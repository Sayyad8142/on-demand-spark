// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
const dir = resolve(__dirname, '../../../docs/step-counter-removal-2026-12-15/database');
const retirement = readFileSync(resolve(dir, '001_retire_step_penalties.sql'), 'utf8');
const correction = readFileSync(resolve(dir, '002_recalculate_affected.sql'), 'utf8');
const W = '11111111-1111-1111-1111-111111111111';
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
      last_7_days_completed_bookings int, admin_fault_7d int, acceptance_rate_7d numeric,
      total_requests_7d int, rating_bucket text, priority_score_updated_at timestamptz, score_reason text);
    CREATE TABLE ops_settings(key text PRIMARY KEY, value text);
    INSERT INTO ops_settings VALUES ('dispatch.priority_score_reachability_boost_enabled','off');
    CREATE TABLE bookings(id uuid PRIMARY KEY, worker_id uuid, user_id uuid, status text, completed_at timestamptz);
    CREATE TABLE worker_reach_events(id serial PRIMARY KEY, booking_id uuid, worker_id uuid,
      user_id uuid, reach_outcome text, source text, note text, created_at timestamptz DEFAULT now());
    CREATE TABLE worker_fault_events(worker_id uuid, created_at timestamptz DEFAULT now());
    CREATE TABLE booking_requests(worker_id uuid,status text,created_at timestamptz DEFAULT now());
    CREATE TABLE booking_worker_movement_checks(booking_id uuid PRIMARY KEY, worker_id uuid,
      checked_at timestamptz, low_movement_flag boolean, low_movement_reason text, movement_status text);
    CREATE FUNCTION _late_start_active_points(uuid) RETURNS int LANGUAGE sql AS $$ SELECT 5 $$;
    INSERT INTO workers(id) VALUES ('${W}');
    INSERT INTO bookings VALUES ('${B}','${W}',null,'completed',now());
  `);
  await db.exec(readFileSync(resolve(dir, 'baseline/recalc_worker_priority_score_one.sql'), 'utf8'));
  await db.exec(readFileSync(resolve(dir, 'baseline/trg_auto_reach_event_from_movement.sql'), 'utf8'));
  await db.exec(`CREATE TRIGGER movement_reach AFTER INSERT OR UPDATE ON booking_worker_movement_checks
    FOR EACH ROW EXECUTE FUNCTION trg_auto_reach_event_from_movement();`);
});
afterEach(async () => { await db.close(); });
const event = (source: string, note: string, days = 0) => db.exec(`INSERT INTO worker_reach_events
  (booking_id,worker_id,reach_outcome,source,note,created_at)
  VALUES ('${B}','${W}','not_reached','${source}','${note}',now()-interval '${days} days');`);
const recalc = () => db.exec(`SELECT recalc_worker_priority_score_one('${W}');`);
const score = async () => (await db.query<{ priority_score: string; not_reached_7d: number }>('SELECT priority_score,not_reached_7d FROM workers')).rows[0];

describe('coordinated step retirement in isolated PostgreSQL', () => {
  it('removes only step-derived deductions, preserving history and other score terms', async () => {
    await event('auto','auto-detected: Only 0 steps');
    await recalc(); expect(Number((await score()).priority_score)).toBe(35);
    await db.exec(retirement); await recalc();
    expect(Number((await score()).priority_score)).toBe(40);
    expect((await score()).not_reached_7d).toBe(0);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(1);
  });
  for (const status of ['not_started','low_movement','unsupported','permission_denied','error']) {
    it(`legacy ${status} submission cannot create a new not-reached event`, async () => {
      await db.exec(retirement);
      await db.exec(`INSERT INTO booking_worker_movement_checks VALUES ('${B}','${W}',now(),true,'0 steps','${status}');
        UPDATE booking_worker_movement_checks SET low_movement_flag=true;`);
      expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(0);
      expect((await db.query('SELECT * FROM booking_worker_movement_checks')).rows).toHaveLength(1);
    });
  }
  it('retains genuine customer/Admin incidents and unrelated automatic incidents', async () => {
    await event('user','auto-detected: customer reported failure');
    await event('admin','Confirmed worker did not arrive');
    await event('auto','Independent incident, not a movement check');
    await event('auto','auto-detected: Only 0 steps');
    await db.exec(retirement); await recalc();
    expect((await score()).not_reached_7d).toBe(3);
    expect(Number((await score()).priority_score)).toBe(25);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(4);
  });
  it('corrects affected workers idempotently and preserves expired historical events', async () => {
    await event('auto','auto-detected: Only 0 steps');
    await event('auto','auto-detected: Old 0 steps',30);
    await recalc(); await db.exec(retirement); await db.exec(correction);
    expect(Number((await score()).priority_score)).toBe(40);
    await db.exec(correction); expect(Number((await score()).priority_score)).toBe(40);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(2);
  });
  it('refuses historical score correction before the penalty shield is installed', async () => {
    await expect(db.exec(correction)).rejects.toThrow('correction_requires_retirement');
    await db.exec('ROLLBACK');
    await expect(db.exec(readFileSync(resolve(dir, '005_recalculate_fairness_OPTIONAL.sql'), 'utf8')))
      .rejects.toThrow('fairness_correction_requires_policy');
    await db.exec('ROLLBACK');
  });
  it('refuses to overwrite an Admin scoring change made after the captured baseline', async () => {
    await db.exec('CREATE OR REPLACE FUNCTION recalc_worker_priority_score_one(p_worker_id uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$;');
    await expect(db.exec(retirement)).rejects.toThrow('STEP_RETIREMENT_BASELINE_CHANGED');
    await db.exec('ROLLBACK');
  });
  it('identifies only the proven movement-trigger source/signature, never missing data', async () => {
    await db.exec(retirement);
    const r = await db.query<{ step: boolean; other: boolean; missing: boolean }>(`SELECT
      is_step_generated_reach_event('auto','auto-detected: Only 0 steps') AS step,
      is_step_generated_reach_event('admin','auto-detected: Only 0 steps') AS other,
      is_step_generated_reach_event(null,null) AS missing`);
    expect(r.rows[0]).toEqual({ step: true, other: false, missing: false });
  });
  it('optional fairness policy gives equal scores despite Android heartbeat delays and keeps genuine incidents', async () => {
    await db.exec(retirement);
    await db.exec("UPDATE ops_settings SET value='on'; UPDATE workers SET last_heartbeat_at=now();");
    await event('admin', 'Confirmed worker incident');
    await recalc();
    expect(Number((await score()).priority_score)).toBe(43);
    await db.exec("UPDATE workers SET last_heartbeat_at=now()-interval '30 minutes';");
    await recalc();
    expect(Number((await score()).priority_score)).toBe(35);
    await db.exec(readFileSync(resolve(dir, '004_heartbeat_priority_fairness_OPTIONAL.sql'), 'utf8'));
    for (const age of ['0 minutes', '5 minutes', '30 minutes', '8 hours']) {
      await db.exec(`UPDATE workers SET last_heartbeat_at=now()-interval '${age}';`);
      await recalc();
      expect(Number((await score()).priority_score)).toBe(35);
      expect((await score()).not_reached_7d).toBe(1);
    }
    await db.exec(correction);
    expect(Number((await score()).priority_score)).toBe(35);
    await db.exec(readFileSync(resolve(dir, '005_recalculate_fairness_OPTIONAL.sql'), 'utf8'));
    expect(Number((await score()).priority_score)).toBe(35);
    expect((await db.query('SELECT * FROM worker_reach_events')).rows).toHaveLength(1);
  });
});
