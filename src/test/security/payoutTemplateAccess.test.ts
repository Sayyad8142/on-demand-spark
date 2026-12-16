// @vitest-environment node
// Synthetic-only proof for the approved template read-policy correction.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/security-phase1-2026-12-16');
const POLICY = readFileSync(resolve(dir, '006_payout_notification_templates_private.sql'), 'utf8');
const ROLLBACK = readFileSync(resolve(dir, '006_payout_notification_templates_private_ROLLBACK.sql'), 'utf8');

const ADMIN = '33333333-3333-3333-3333-333333333333';
const PRIVILEGED_ADMIN = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const WORKER_AUTH = '11111111-1111-1111-1111-111111111111';
const WORKER_EN = 'aaaaaaaa-1111-1111-1111-111111111111';
const WORKER_HI = 'aaaaaaaa-2222-2222-2222-222222222222';
const WORKER_TE = 'aaaaaaaa-3333-3333-3333-333333333333';
const PAYOUT = 'bbbbbbbb-0000-0000-0000-000000000001';
const KEYS = [
  'BANK_REGISTERED', 'BANK_REGISTRATION_REQUIRED', 'DAILY_SCHEDULED', 'DAILY_SUCCESS',
  'HOLD:bank_details_required', 'HOLD:other', 'HOLD:under_review', 'HOLD:upi_limit_reached',
  'HOLD:waiting_earlier', 'INSTANT_COMPLETED', 'INSTANT_ONE_LEFT', 'INSTANT_SUCCESS',
  'PAYOUT_FAILED', 'PAYOUT_INITIATED', 'PAYOUT_ON_HOLD', 'PAYOUT_PROCESSING',
  'PAYOUT_RECOVERED', 'PAYOUT_RETRY_SCHEDULED', 'PAYOUT_SUCCESS_RECOVERED',
];
const LANGS = ['en', 'hi', 'te'] as const;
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
    CREATE TABLE workers(id uuid PRIMARY KEY, preferred_language text);
    CREATE TABLE payout_notification_templates(key text NOT NULL, lang text NOT NULL, title text NOT NULL, body text NOT NULL);
    CREATE TABLE notification_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, dedupe text,
      worker_id uuid, event_type text, title text, body text, data jsonb);
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
    ALTER TABLE payout_notification_templates ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Signed-in read payout notification templates" ON payout_notification_templates
      FOR SELECT TO authenticated USING (true);

    CREATE FUNCTION _payout_fill(input_text text, params jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS
      $$ SELECT replace(input_text, '{amount}', coalesce(params->>'amount','')) $$;
    CREATE FUNCTION _notify_worker_payout_event(_dedupe text, _worker uuid, _payout uuid, _type text,
      _title text, _body text, _data jsonb) RETURNS void LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO notification_events(dedupe,worker_id,event_type,title,body,data)
      VALUES (_dedupe,_worker,_type,_title,_body,_data);
    END $$;
    CREATE FUNCTION _notify_payout_localized(_dedupe text, _worker uuid, _payout uuid, _type text, _key text, _params jsonb)
    RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
    DECLARE lang text; t record; d jsonb:=jsonb_build_object('message_key',_key,'params',coalesce(_params,'{}'::jsonb)); mt text; mb text;
    BEGIN
      SELECT coalesce(preferred_language,'en') INTO lang FROM workers WHERE id=_worker;
      lang:=coalesce(lang,'en');
      FOR t IN SELECT * FROM payout_notification_templates WHERE key=_key LOOP
        d:=d||jsonb_build_object('title_'||t.lang,_payout_fill(t.title,_params),'body_'||t.lang,_payout_fill(t.body,_params));
        IF t.lang=lang THEN mt:=_payout_fill(t.title,_params); mb:=_payout_fill(t.body,_params); END IF;
      END LOOP;
      IF mt IS NULL THEN mt:=d->>'title_en'; mb:=d->>'body_en'; END IF;
      IF mt IS NULL THEN RETURN; END IF;
      d:=d||jsonb_build_object('language',lang)||(SELECT coalesce(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each_text(coalesce(_params,'{}'::jsonb)) x(k,v));
      PERFORM _notify_worker_payout_event(_dedupe,_worker,_payout,_type,mt,mb,d);
    EXCEPTION WHEN OTHERS THEN NULL;
    END $function$;
    CREATE FUNCTION _notify_payout_localized_hold(_dedupe text, _worker uuid, _payout uuid, _amount numeric, _code text)
    RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
    DECLARE lang text; t record; r text; d jsonb; mt text; mb text; amt text:=trim(to_char(_amount,'FM999999990.##'));
    BEGIN
      amt:=rtrim(amt,'.');
      SELECT coalesce(preferred_language,'en') INTO lang FROM workers WHERE id=_worker; lang:=coalesce(lang,'en');
      d:=jsonb_build_object('message_key','PAYOUT_ON_HOLD','params',jsonb_build_object('amount',amt,'reason_code',_code),'amount_inr',amt,'reason_code',_code,'currency','INR');
      FOR t IN SELECT * FROM payout_notification_templates WHERE key='PAYOUT_ON_HOLD' LOOP
        SELECT x.body INTO r FROM payout_notification_templates x WHERE x.key='HOLD:'||_code AND x.lang=t.lang;
        d:=d||jsonb_build_object('title_'||t.lang,t.title,'body_'||t.lang,_payout_fill(t.body,jsonb_build_object('amount',amt,'reason',coalesce(r,''))));
        IF t.lang=lang THEN mt:=t.title; mb:=d->>('body_'||t.lang); END IF;
      END LOOP;
      IF mt IS NULL THEN mt:=d->>'title_en'; mb:=d->>'body_en'; END IF;
      IF mt IS NULL THEN RETURN; END IF;
      PERFORM _notify_worker_payout_event(_dedupe,_worker,_payout,'PAYOUT_ON_HOLD',mt,mb,d||jsonb_build_object('language',lang));
    EXCEPTION WHEN OTHERS THEN NULL;
    END $function$;

    REVOKE EXECUTE ON FUNCTION _notify_payout_localized(text,uuid,uuid,text,text,jsonb) FROM PUBLIC, anon, authenticated;
    REVOKE EXECUTE ON FUNCTION _notify_payout_localized_hold(text,uuid,uuid,numeric,text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION _notify_payout_localized(text,uuid,uuid,text,text,jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION _notify_payout_localized_hold(text,uuid,uuid,numeric,text) TO service_role;

    INSERT INTO user_roles VALUES ('${ADMIN}','admin'), ('${PRIVILEGED_ADMIN}','admin'),
      ('${WORKER_AUTH}','worker'), ('${CUSTOMER}','customer');
    INSERT INTO workers VALUES ('${WORKER_EN}','en'), ('${WORKER_HI}','hi'), ('${WORKER_TE}','te');
  `);
  const rows = KEYS.flatMap(key => LANGS.map(lang =>
    `('${key}','${lang}','Synthetic ${lang} ${key}','Synthetic {amount} ${lang} ${key}')`)).join(',');
  await db.exec(`INSERT INTO payout_notification_templates(key,lang,title,body) VALUES ${rows};`);
});

afterEach(async () => { await db.close(); });

describe('payout notification template access — isolated synthetic data', () => {
  it('removes ordinary signed-in reads while preserving both Admin levels and service management', async () => {
    expect(await as(CUSTOMER, 'SELECT key FROM payout_notification_templates')).toHaveLength(57);
    await db.exec(POLICY);

    expect(await as(null, 'SELECT key FROM payout_notification_templates', 'anon')).toEqual([]);
    expect(await as(CUSTOMER, 'SELECT key FROM payout_notification_templates')).toEqual([]);
    expect(await as(WORKER_AUTH, 'SELECT key FROM payout_notification_templates')).toEqual([]);
    for (const uid of [ADMIN, PRIVILEGED_ADMIN]) {
      expect(await as(uid, 'SELECT key FROM payout_notification_templates')).toHaveLength(57);
      await expect(as(uid, `INSERT INTO payout_notification_templates VALUES ('NEW','en','No','No')`))
        .rejects.toThrow(/row-level security/);
    }
    expect(await as(null, 'SELECT key FROM payout_notification_templates', 'service_role')).toHaveLength(57);
    expect(await as(null, `UPDATE payout_notification_templates SET title='Service edit'
      WHERE key='PAYOUT_INITIATED' AND lang='en' RETURNING key`, 'service_role')).toHaveLength(1);
  });

  it('renders all 19 keys in English, Hindi and Telugu after the policy correction', async () => {
    await db.exec(POLICY);
    const workers = { en: WORKER_EN, hi: WORKER_HI, te: WORKER_TE };
    for (const key of KEYS) {
      for (const lang of LANGS) {
        const dedupe = `synthetic-${key}-${lang}`;
        await as(null, `SELECT _notify_payout_localized('${dedupe}','${workers[lang]}','${PAYOUT}',
          'SYNTHETIC_TEST','${key}','{"amount":"123"}'::jsonb)`, 'service_role');
        const events = await as<{ event_type: string; title: string; body: string; data: Record<string, unknown> }>(
          null, `SELECT event_type,title,body,data FROM notification_events WHERE dedupe='${dedupe}'`, 'service_role');
        expect(events).toHaveLength(1);
        expect(events[0].event_type).toBe('SYNTHETIC_TEST');
        expect(events[0].data).toMatchObject({ message_key: key, language: lang, amount: '123' });
        expect(events[0].title).toContain(lang);
        expect(events[0].body).toContain('123');
        expect(events[0].data[`title_${lang}`]).toBe(events[0].title);
        expect(events[0].data[`body_${lang}`]).toBe(events[0].body);
      }
    }
    expect(await as(null, 'SELECT id FROM notification_events', 'service_role')).toHaveLength(57);
  });

  it('simulates localized hold delivery without creating a payout', async () => {
    await db.exec(POLICY);
    for (const [lang, worker] of [['en', WORKER_EN], ['hi', WORKER_HI], ['te', WORKER_TE]] as const) {
      await as(null, `SELECT _notify_payout_localized_hold('hold-${lang}','${worker}','${PAYOUT}',1250,'other')`, 'service_role');
      const events = await as<{ event_type: string; data: Record<string, unknown> }>(null,
        `SELECT event_type,data FROM notification_events WHERE dedupe='hold-${lang}'`, 'service_role');
      expect(events).toHaveLength(1);
      expect(events[0].event_type).toBe('PAYOUT_ON_HOLD');
      // PGlite leaves unused '#' placeholders in to_char output; production PostgreSQL does not.
      expect(events[0].data).toMatchObject({
        message_key: 'PAYOUT_ON_HOLD', language: lang,
        amount_inr: expect.stringMatching(/^1250#*$/), currency: 'INR',
      });
    }
  });

  it('preserves every template row and the targeted rollback restores only the old read policy', async () => {
    const before = await as(null, 'SELECT key,lang,title,body FROM payout_notification_templates ORDER BY key,lang', 'service_role');
    await db.exec(POLICY);
    expect(await as(null, 'SELECT key,lang,title,body FROM payout_notification_templates ORDER BY key,lang', 'service_role')).toEqual(before);
    await db.exec(ROLLBACK);
    expect(await as(CUSTOMER, 'SELECT key FROM payout_notification_templates')).toHaveLength(57);
    expect(await as(null, 'SELECT key,lang,title,body FROM payout_notification_templates ORDER BY key,lang', 'service_role')).toEqual(before);
  });
});
