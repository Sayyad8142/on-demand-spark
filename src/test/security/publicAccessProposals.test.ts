// @vitest-environment node
// Isolated proof for undeployed, two-stage proposals 007/008; no live calls.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/security-phase1-2026-12-16');
const FLATS_A = readFileSync(resolve(dir, '007_flats_public_catalogue_PROPOSED.sql'), 'utf8');
const FLATS_B = readFileSync(resolve(dir, '007B_flats_base_table_restrictions_PROPOSED.sql'), 'utf8');
const FLATS_A_ROLLBACK = readFileSync(resolve(dir, '007_flats_public_catalogue_PROPOSED_ROLLBACK.sql'), 'utf8');
const FLATS_B_ROLLBACK = readFileSync(resolve(dir, '007B_flats_base_table_restrictions_PROPOSED_ROLLBACK.sql'), 'utf8');
const CONFIG_A = readFileSync(resolve(dir, '008_app_config_public_projection_PROPOSED.sql'), 'utf8');
const CONFIG_B = readFileSync(resolve(dir, '008B_app_config_base_table_restrictions_PROPOSED.sql'), 'utf8');
const CONFIG_A_ROLLBACK = readFileSync(resolve(dir, '008_app_config_public_projection_PROPOSED_ROLLBACK.sql'), 'utf8');
const CONFIG_B_ROLLBACK = readFileSync(resolve(dir, '008B_app_config_base_table_restrictions_PROPOSED_ROLLBACK.sql'), 'utf8');
const VERIFY = readFileSync(resolve(dir, '009_public_access_verification_PROPOSED.sql'), 'utf8');
const ADMIN = '33333333-3333-3333-3333-333333333333';
const PRIVILEGED_ADMIN = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const OTHER_USER = '66666666-6666-6666-6666-666666666666';
const WORKER_AUTH = '11111111-1111-1111-1111-111111111111';
const COMMUNITY = '77777777-7777-7777-7777-777777777777';
const OTHER_COMMUNITY = '77777777-7777-7777-7777-777777777778';
const BUILDING = '88888888-8888-8888-8888-888888888888';
const FLAT = '99999999-9999-9999-9999-999999999999';
const OTHER_FLAT = '99999999-9999-9999-9999-999999999998';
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
    CREATE FUNCTION has_role(_user_id uuid, _role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO 'public' AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_user_id AND role=_role) $$;
    CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO 'public' AS $$ SELECT public.has_role(auth.uid(), 'admin'::public.app_role) $$;
    CREATE TABLE communities(id uuid PRIMARY KEY, is_active boolean NOT NULL DEFAULT true);
    CREATE TABLE profiles(id uuid PRIMARY KEY, flat_id uuid, community_id uuid);
    CREATE TABLE flats(id uuid PRIMARY KEY, building_id uuid, community_id uuid NOT NULL, flat_no text NOT NULL,
      created_at timestamptz, updated_at timestamptz, display_name text, tower integer, floor integer, door integer, flat_size text);
    CREATE TABLE app_config(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), min_worker_version_code integer NOT NULL DEFAULT 1,
      created_at timestamptz DEFAULT now(), min_user_version_code integer NOT NULL DEFAULT 1,
      min_user_version_name text NOT NULL DEFAULT '1.0.0', user_update_message text NOT NULL DEFAULT 'Update',
      play_store_url_user text NOT NULL DEFAULT 'user-store', latest_version_name text NOT NULL DEFAULT '1.0.0',
      force_update boolean NOT NULL DEFAULT false, update_title text NOT NULL DEFAULT 'Update',
      soft_update_message text NOT NULL DEFAULT 'Update', soft_update_enabled boolean NOT NULL DEFAULT false,
      ios_store_url text NOT NULL DEFAULT 'ios-store', release_notes text, updated_at timestamptz NOT NULL DEFAULT now(),
      play_store_url_worker text NOT NULL DEFAULT 'worker-store', ios_store_url_worker text NOT NULL DEFAULT 'worker-ios',
      support_phone text NOT NULL DEFAULT 'public-support', latest_worker_version_name text NOT NULL DEFAULT '10.0.0',
      min_worker_version_name text NOT NULL DEFAULT '10.0.0', worker_hard_update_enabled boolean NOT NULL DEFAULT false,
      worker_soft_update_enabled boolean NOT NULL DEFAULT false, worker_update_title text NOT NULL DEFAULT 'Worker update',
      worker_update_message text NOT NULL DEFAULT 'Worker update', worker_release_notes text NOT NULL DEFAULT 'Worker notes',
      worker_support_phone text NOT NULL DEFAULT 'private-worker-support', enable_pay_after_service boolean NOT NULL DEFAULT true,
      disable_online_payments boolean NOT NULL DEFAULT false, bypass_worker_freshness_gate boolean NOT NULL DEFAULT true,
      enable_bank_payout_details boolean NOT NULL DEFAULT true, bookings_paused boolean NOT NULL DEFAULT false,
      bookings_paused_message text, scheduled_bookings_paused boolean NOT NULL DEFAULT true);
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
    ALTER TABLE flats ENABLE ROW LEVEL SECURITY; ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Public read flats" ON flats FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY "public_read_flats" ON flats FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY "admin_manage_flats" ON flats FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY "Public can read app_config" ON app_config FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY "app_config_authenticated_read" ON app_config FOR SELECT TO authenticated USING (true);
    CREATE POLICY "app_config_admin_insert" ON app_config FOR INSERT TO authenticated WITH CHECK (is_admin());
    CREATE POLICY "app_config_admin_update" ON app_config FOR UPDATE TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    INSERT INTO user_roles VALUES ('${ADMIN}','admin'), ('${PRIVILEGED_ADMIN}','admin'),
      ('${CUSTOMER}','customer'), ('${OTHER_USER}','customer'), ('${WORKER_AUTH}','worker');
    INSERT INTO communities VALUES ('${COMMUNITY}',true), ('${OTHER_COMMUNITY}',false);
    INSERT INTO flats(id,building_id,community_id,flat_no,display_name,tower,floor,door,flat_size) VALUES
      ('${FLAT}','${BUILDING}','${COMMUNITY}','101','Synthetic home',1,1,1,'2BHK'),
      ('${OTHER_FLAT}',NULL,'${OTHER_COMMUNITY}','V1','Other home',NULL,NULL,NULL,'3BHK');
    INSERT INTO profiles(id,flat_id,community_id) VALUES
      ('${CUSTOMER}','${FLAT}','${COMMUNITY}'), ('${OTHER_USER}','${OTHER_FLAT}','${OTHER_COMMUNITY}');
    INSERT INTO app_config(bookings_paused_message) VALUES ('Synthetic pause');
  `);
});
afterEach(async () => { await db.close(); });

describe('undeployed two-stage public-access corrections', () => {
  it('Stage A adds minimal readers while every legacy installed-app table read remains unchanged', async () => {
    expect(await as(null, 'SELECT flat_size FROM flats', 'anon')).toHaveLength(2);
    expect(await as(null, 'SELECT bypass_worker_freshness_gate FROM app_config', 'anon')).toHaveLength(1);
    await db.exec(FLATS_A); await db.exec(CONFIG_A);

    expect(await as(null, 'SELECT flat_size FROM flats', 'anon')).toHaveLength(2);
    expect(await as(null, 'SELECT bypass_worker_freshness_gate FROM app_config', 'anon')).toHaveLength(1);
    const rows = await as<Record<string, unknown>>(null,
      `SELECT * FROM get_community_flats('${COMMUNITY}','${BUILDING}')`, 'anon');
    expect(rows).toEqual([{ id: FLAT, building_id: BUILDING, community_id: COMMUNITY, flat_no: '101', display_name: 'Synthetic home' }]);
    expect(rows[0]).not.toHaveProperty('flat_size');
    expect(rows[0]).not.toHaveProperty('tower');
    expect(await as(null, `SELECT * FROM get_community_flats('${OTHER_COMMUNITY}',NULL)`, 'anon')).toEqual([]);

    const config = (await as<{ get_public_app_config: Record<string, unknown> }>(null, 'SELECT get_public_app_config()', 'anon'))[0].get_public_app_config;
    expect(config).toMatchObject({ enable_pay_after_service: true, bookings_paused: false,
      scheduled_bookings_paused: true, bookings_paused_message: 'Synthetic pause', support_phone: 'public-support' });
    expect(Object.keys(config)).toHaveLength(17);
    for (const key of ['bypass_worker_freshness_gate','worker_support_phone','enable_bank_payout_details',
      'disable_online_payments','min_worker_version_code','play_store_url_worker','id','created_at']) {
      expect(config).not.toHaveProperty(key);
    }
  });

  it('007 Stage B hides all flat details from public base reads while preserving Admin and internal access', async () => {
    await db.exec(FLATS_A); await db.exec(FLATS_B);
    await expect(as(null, 'SELECT flat_size FROM flats', 'anon')).rejects.toThrow(/permission denied/);
    expect(await as(CUSTOMER, 'SELECT flat_size FROM flats')).toEqual([]);
    expect(await as(WORKER_AUTH, 'SELECT id FROM flats')).toEqual([]);
    expect(await as(null, `SELECT * FROM get_community_flats('${COMMUNITY}','${BUILDING}')`, 'anon')).toHaveLength(1);
    for (const uid of [ADMIN, PRIVILEGED_ADMIN]) expect(await as(uid, 'SELECT flat_size FROM flats')).toHaveLength(2);
    expect(await as(ADMIN, `UPDATE flats SET flat_size='4BHK' WHERE id='${FLAT}' RETURNING id`)).toHaveLength(1);
    expect(await as(null, 'SELECT tower,flat_size FROM flats', 'service_role')).toHaveLength(2);
  });

  it('008 Stage B hides internal configuration while preserving Admin management and public flags', async () => {
    await db.exec(CONFIG_A); await db.exec(CONFIG_B);
    await expect(as(null, 'SELECT support_phone FROM app_config', 'anon')).rejects.toThrow(/permission denied/);
    expect(await as(CUSTOMER, 'SELECT support_phone FROM app_config')).toEqual([]);
    const result = (await as<{ get_public_app_config: Record<string, unknown> }>(null, 'SELECT get_public_app_config()', 'anon'))[0].get_public_app_config;
    expect(result).toMatchObject({ enable_pay_after_service: true, bookings_paused: false,
      scheduled_bookings_paused: true, support_phone: 'public-support', play_store_url_user: 'user-store' });
    for (const uid of [ADMIN, PRIVILEGED_ADMIN]) expect(await as(uid, 'SELECT bypass_worker_freshness_gate FROM app_config')).toHaveLength(1);
    expect(await as(ADMIN, 'UPDATE app_config SET bookings_paused=true RETURNING id')).toHaveLength(1);
    expect(await as(CUSTOMER, 'UPDATE app_config SET bookings_paused=true RETURNING id')).toEqual([]);
    expect(await as(null, 'SELECT bypass_worker_freshness_gate FROM app_config', 'service_role')).toHaveLength(1);
    await as(null, 'DELETE FROM app_config', 'service_role');
    expect(await as(ADMIN, "INSERT INTO app_config(enable_pay_after_service) VALUES(false) RETURNING id,enable_pay_after_service")).toHaveLength(1);
  });

  it('targeted rollbacks restore captured table access before removing only the new readers', async () => {
    await db.exec(FLATS_A); await db.exec(CONFIG_A); await db.exec(FLATS_B); await db.exec(CONFIG_B);
    await db.exec(FLATS_B_ROLLBACK); await db.exec(CONFIG_B_ROLLBACK);
    expect(await as(null, 'SELECT flat_size FROM flats', 'anon')).toHaveLength(2);
    expect(await as(null, 'SELECT support_phone FROM app_config', 'anon')).toHaveLength(1);
    expect(await as(null, `SELECT * FROM get_community_flats('${COMMUNITY}','${BUILDING}')`, 'anon')).toHaveLength(1);
    expect((await as(null, 'SELECT get_public_app_config()', 'anon'))).toHaveLength(1);
    await db.exec(FLATS_A_ROLLBACK); await db.exec(CONFIG_A_ROLLBACK);
    await expect(as(null, `SELECT * FROM get_community_flats('${COMMUNITY}',NULL)`, 'anon')).rejects.toThrow(/does not exist/);
    await expect(as(null, 'SELECT get_public_app_config()', 'anon')).rejects.toThrow(/does not exist/);
  });

  it('read-only verification passes only after both Stage A and Stage B corrections', async () => {
    await db.exec(FLATS_A); await db.exec(CONFIG_A); await db.exec(FLATS_B); await db.exec(CONFIG_B);
    const rows = await db.query<{ label: string; ok: boolean }>(VERIFY);
    expect(rows.rows).toHaveLength(15);
    expect(rows.rows.every(row => row.ok)).toBe(true);
  });

  it('007 refuses to stack on the separate Admin flat-view package', async () => {
    await db.exec(FLATS_A);
    await db.exec('CREATE VIEW admin_flats AS SELECT * FROM flats');
    await expect(db.exec(FLATS_B)).rejects.toThrow(/CONFLICTING_ADMIN_FLATS_PACKAGE/);
  });

  it('008 refuses to stack on the separate Admin private-config package', async () => {
    await db.exec(CONFIG_A);
    await db.exec('CREATE SCHEMA admin_private; CREATE TABLE admin_private.app_operational_config(singleton boolean PRIMARY KEY)');
    await expect(db.exec(CONFIG_B)).rejects.toThrow(/CONFLICTING_ADMIN_CONFIG_PACKAGE/);
  });
});
