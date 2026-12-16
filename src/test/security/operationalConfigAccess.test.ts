// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/security-phase1-2026-12-16');
const POLICY = readFileSync(resolve(dir, '011_operational_config_read_restrictions.sql'), 'utf8');
const ROLLBACK = readFileSync(resolve(dir, '011_operational_config_read_restrictions_ROLLBACK.sql'), 'utf8');
const ADMIN = '33333333-3333-3333-3333-333333333333';
const PRIVILEGED_ADMIN = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const WORKER = '11111111-1111-1111-1111-111111111111';
let db: PGlite;

const as = async <T = Record<string, unknown>>(uid: string | null, sql: string, role = 'authenticated') => {
  const claims = JSON.stringify(uid ? { sub: uid, role } : { role });
  await db.exec(`SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return (await db.query<T>(sql)).rows; }
  finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`); }
};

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
    CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public' AS
      $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role='admin') $$;
    CREATE TABLE surge_pricing_rules(id int PRIMARY KEY, community text, multiplier numeric);
    CREATE TABLE dispatch_config(id int PRIMARY KEY, worker_ttl_seconds int, is_active boolean);
    CREATE TABLE start_otp_config(id boolean PRIMARY KEY, enabled boolean, max_attempts int, ttl_minutes int);
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
    ALTER TABLE surge_pricing_rules ENABLE ROW LEVEL SECURITY;
    ALTER TABLE dispatch_config ENABLE ROW LEVEL SECURITY;
    ALTER TABLE start_otp_config ENABLE ROW LEVEL SECURITY;
    CREATE POLICY surge_admin_all ON surge_pricing_rules FOR ALL TO public USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY surge_read_authenticated ON surge_pricing_rules FOR SELECT TO public USING (auth.uid() IS NOT NULL);
    CREATE POLICY dispatch_config_admin_all ON dispatch_config FOR ALL TO public USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY dispatch_config_authenticated_read ON dispatch_config FOR SELECT TO authenticated USING (true);
    CREATE POLICY "Signed-in users can read start code settings" ON start_otp_config FOR SELECT TO authenticated USING (true);
    INSERT INTO user_roles VALUES ('${ADMIN}','admin'), ('${PRIVILEGED_ADMIN}','admin'),
      ('${CUSTOMER}','customer'), ('${WORKER}','worker');
    INSERT INTO surge_pricing_rules VALUES (1,'synthetic-community',1.0);
    INSERT INTO dispatch_config VALUES (1,60,true);
    INSERT INTO start_otp_config VALUES (true,true,5,15);
  `);
});

afterEach(async () => { await db.close(); });

describe('operational configuration access — synthetic fixtures only', () => {
  it('blocks anonymous, customer and worker reads while preserving both Admin levels and internal service access', async () => {
    await db.exec(POLICY);
    for (const table of ['surge_pricing_rules', 'dispatch_config', 'start_otp_config']) {
      expect(await as(null, `SELECT * FROM ${table}`, 'anon')).toEqual([]);
      expect(await as(CUSTOMER, `SELECT * FROM ${table}`)).toEqual([]);
      expect(await as(WORKER, `SELECT * FROM ${table}`)).toEqual([]);
      for (const admin of [ADMIN, PRIVILEGED_ADMIN]) {
        expect(await as(admin, `SELECT * FROM ${table}`)).toHaveLength(1);
      }
      expect(await as(null, `SELECT * FROM ${table}`, 'service_role')).toHaveLength(1);
    }
  });

  it('preserves Admin Start OTP configuration management without changing its values', async () => {
    await db.exec(POLICY);
    for (const admin of [ADMIN, PRIVILEGED_ADMIN]) {
      expect(await as(admin, `UPDATE start_otp_config SET max_attempts=6 RETURNING max_attempts`)).toEqual([{ max_attempts: 6 }]);
      expect(await as(admin, `UPDATE start_otp_config SET max_attempts=5 RETURNING max_attempts`)).toEqual([{ max_attempts: 5 }]);
    }
    expect(await as(null, 'SELECT enabled,max_attempts,ttl_minutes FROM start_otp_config', 'service_role'))
      .toEqual([{ enabled: true, max_attempts: 5, ttl_minutes: 15 }]);
  });

  it('does not change pricing or dispatch rows and the targeted rollback restores prior reads', async () => {
    await db.exec(POLICY);
    expect(await as(null, 'SELECT community,multiplier FROM surge_pricing_rules', 'service_role'))
      .toEqual([{ community: 'synthetic-community', multiplier: '1.0' }]);
    expect(await as(null, 'SELECT worker_ttl_seconds,is_active FROM dispatch_config', 'service_role'))
      .toEqual([{ worker_ttl_seconds: 60, is_active: true }]);
    await db.exec(ROLLBACK);
    expect(await as(CUSTOMER, 'SELECT id FROM surge_pricing_rules')).toHaveLength(1);
    expect(await as(CUSTOMER, 'SELECT id FROM dispatch_config')).toHaveLength(1);
    expect(await as(CUSTOMER, 'SELECT id FROM start_otp_config')).toHaveLength(1);
  });
});
