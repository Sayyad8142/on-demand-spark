// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it, expect } from 'vitest';

it('diagnostic policy prevents cross-worker and cross-offer writes while preserving own reports and rollback', async () => {
  const db = new PGlite();
  const uid='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${uid}'::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
      CREATE TABLE workers(id uuid,user_id text,deleted_at timestamptz);
      CREATE TABLE booking_requests(id uuid,booking_id uuid,worker_id uuid);
      CREATE TABLE worker_missed_booking_diagnostics(worker_id uuid,user_id text,booking_id uuid,booking_request_id uuid);
      GRANT SELECT ON workers,booking_requests TO authenticated;
      GRANT SELECT,INSERT ON worker_missed_booking_diagnostics TO authenticated;
      ALTER TABLE worker_missed_booking_diagnostics ENABLE ROW LEVEL SECURITY;
      CREATE POLICY authenticated_insert_own_diagnostics ON worker_missed_booking_diagnostics FOR INSERT TO authenticated WITH CHECK(true);
      CREATE POLICY workers_read_own_diagnostics ON worker_missed_booking_diagnostics FOR SELECT TO authenticated USING(true);
      INSERT INTO workers VALUES('${uid}','${uid}',null),('${other}','${other}',null);
      INSERT INTO booking_requests VALUES('${uid}','${uid}','${uid}'),('${other}','${other}','${other}');`);
    await db.exec(readFileSync(resolve('docs/security-completion-2026-12-16/014_diagnostics_own_offer.sql'),'utf8'));
    await db.exec('SET ROLE authenticated');
    await expect(db.exec(`INSERT INTO worker_missed_booking_diagnostics VALUES('${other}','${uid}',null,null)`)).rejects.toThrow(/row-level security/);
    await expect(db.exec(`INSERT INTO worker_missed_booking_diagnostics VALUES('${uid}','${uid}','${other}','${other}')`)).rejects.toThrow(/row-level security/);
    await db.exec(`INSERT INTO worker_missed_booking_diagnostics VALUES('${uid}','${uid}','${uid}','${uid}'),('${uid}',null,null,null)`);
    expect((await db.query('SELECT * FROM worker_missed_booking_diagnostics')).rows).toHaveLength(2);
    await db.exec('RESET ROLE');
    await db.exec(`INSERT INTO worker_missed_booking_diagnostics VALUES('${other}','${uid}',null,null)`);
    await db.exec('SET ROLE authenticated');
    expect((await db.query('SELECT * FROM worker_missed_booking_diagnostics')).rows).toHaveLength(2);
    await db.exec('RESET ROLE');
    await db.exec(readFileSync(resolve('docs/security-completion-2026-12-16/rollback/014_diagnostics.sql'),'utf8'));
    await db.exec('SET ROLE authenticated');
    expect((await db.query('SELECT * FROM worker_missed_booking_diagnostics')).rows).toHaveLength(3);
  } finally { await db.close(); }
});