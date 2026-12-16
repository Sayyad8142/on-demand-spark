// Audit reproductions, NOT fixes. All records/roles are isolated synthetic fixtures.
// These assertions document production gaps so the later correction must update them.
// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
const worker = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const other = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const user = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    -- Live switch row is absent; deployed offer_generation_required defaults to false.
    CREATE FUNCTION public.offer_generation_required() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    CREATE TABLE workers(id uuid PRIMARY KEY,user_id text);
    INSERT INTO workers VALUES ('${worker}','${user}'),('${other}','another-login');
    CREATE TABLE booking_requests(
      id uuid PRIMARY KEY,booking_id uuid,worker_id uuid,status text,timeout_at timestamptz,
      offered_at timestamptz,first_timeout_at timestamptz,unacked_retry_at timestamptz,
      redelivery_count int,last_reoffered_at timestamptz,order_sequence int,wave_number int,
      selected_at timestamptz,dispatch_route text,offer_generation int,
      push_sent_at timestamptz,popup_shown_at timestamptz,responded_at timestamptz);
    CREATE TABLE booking_offer_events(booking_request_id uuid,booking_id uuid,worker_id uuid,
      event_type text,source text,occurred_at timestamptz DEFAULT now(),
      UNIQUE(booking_request_id,event_type));
    CREATE TABLE diagnostics(worker_id uuid,user_id text);
    GRANT SELECT ON workers TO authenticated;
    GRANT SELECT,UPDATE ON booking_requests TO authenticated;
    ALTER TABLE booking_requests ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_requests ON booking_requests TO authenticated
      USING(worker_id IN(SELECT id FROM workers WHERE user_id=auth.uid()::text))
      WITH CHECK(worker_id IN(SELECT id FROM workers WHERE user_id=auth.uid()::text));
    GRANT INSERT,SELECT ON diagnostics TO authenticated;
    ALTER TABLE diagnostics ENABLE ROW LEVEL SECURITY;
    CREATE POLICY own_diagnostics ON diagnostics TO authenticated
      USING(worker_id IN(SELECT id FROM workers WHERE user_id=auth.uid()::text) OR user_id=auth.uid()::text)
      WITH CHECK(worker_id IN(SELECT id FROM workers WHERE user_id=auth.uid()::text) OR user_id=auth.uid()::text);
  `);
  await db.exec(readFileSync('docs/booking-acceptance-audit-2026-12-16/live-trigger-fixtures.sql', 'utf8'));
  await db.exec(`CREATE TRIGGER audit_log AFTER UPDATE OF status ON booking_requests
    FOR EACH ROW EXECUTE FUNCTION log_booking_offer_server_events();
    CREATE TRIGGER audit_guard BEFORE UPDATE ON booking_requests
    FOR EACH ROW EXECUTE FUNCTION _guard_worker_offer_write();`);
}, 30000);
afterAll(async () => { await db?.close(); });

async function transition(id: string, status: string) {
  await db.query(`INSERT INTO booking_requests(id,booking_id,worker_id,status,timeout_at)
    VALUES($1,$1,$2,'pending',now()+interval '1 minute')`, [id, worker]);
  await db.query('UPDATE booking_requests SET status=$2 WHERE id=$1', [id, status]);
  return (await db.query<{ event_type: string }>('SELECT event_type FROM booking_offer_events WHERE booking_request_id=$1', [id])).rows;
}

it('reproduces the missing timed_out server event (not manual rejection)', async () => {
  expect(await transition('11111111-1111-4111-8111-111111111111', 'timed_out')).toEqual([]);
});
it('reproduces cancelled offer missing a withdrawal/cancellation event', async () => {
  expect(await transition('22222222-2222-4222-8222-222222222222', 'cancelled')).toEqual([]);
});
it('documents expired_unsent currently logged as server_expired, not delivery exclusion', async () => {
  expect(await transition('33333333-3333-4333-8333-333333333333', 'expired_unsent')).toEqual([{ event_type: 'server_expired' }]);
});
it('reproduces own-worker direct fabrication of display telemetry permitted by the current guard', async () => {
  const id = '44444444-4444-4444-8444-444444444444';
  await db.query(`INSERT INTO booking_requests(id,booking_id,worker_id,status,timeout_at)
    VALUES($1,$1,$2,'pending',now()+interval '1 minute')`, [id, worker]);
  await db.exec('SET ROLE authenticated');
  try {
    await db.query('UPDATE booking_requests SET popup_shown_at=now() WHERE id=$1', [id]);
    const { rows } = await db.query<{ recorded: boolean }>('SELECT popup_shown_at IS NOT NULL recorded FROM booking_requests WHERE id=$1', [id]);
    expect(rows).toEqual([{ recorded: true }]);
  } finally { await db.exec('RESET ROLE'); }
});
it('reproduces diagnostic policy accepting another worker ID when user_id is the caller', async () => {
  await db.exec('SET ROLE authenticated');
  try {
    await db.query('INSERT INTO diagnostics(worker_id,user_id) VALUES($1,$2)', [other, user]);
    const { rows } = await db.query<{ worker_id: string }>('SELECT worker_id FROM diagnostics');
    expect(rows).toEqual([{ worker_id: other }]);
  } finally { await db.exec('RESET ROLE'); }
});