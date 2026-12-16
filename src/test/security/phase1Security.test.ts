// @vitest-environment node
// Offline proof of the staged Phase 1 database/storage policies and quiz RPCs.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/security-phase1-2026-12-16');
const POLICY = readFileSync(resolve(dir, '001_quiz_events_faq.sql'), 'utf8');
const ROLLBACK = readFileSync(resolve(dir, '001_quiz_events_faq_ROLLBACK.sql'), 'utf8');
const QR_POLICY = readFileSync(resolve(dir, '002_worker_upi_qr_private.sql'), 'utf8');
const QR_ROLLBACK = readFileSync(resolve(dir, '002_worker_upi_qr_private_ROLLBACK.sql'), 'utf8');
const FAQ_FIX = readFileSync(resolve(dir, '004_faq_policy_scope_fix.sql'), 'utf8');
const FAQ_FIX_ROLLBACK = readFileSync(resolve(dir, '004_faq_policy_scope_fix_ROLLBACK.sql'), 'utf8');
const TARGET_POLICY = readFileSync(resolve(dir, '005_academy_lesson_targets_private.sql'), 'utf8');
const TARGET_ROLLBACK = readFileSync(resolve(dir, '005_academy_lesson_targets_private_ROLLBACK.sql'), 'utf8');

const ADMIN = '33333333-3333-3333-3333-333333333333';
const PRIVILEGED_ADMIN = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const WORKER_AUTH = '11111111-1111-1111-1111-111111111111';
const OTHER_WORKER_AUTH = '22222222-2222-2222-2222-222222222222';
const WORKER = 'aaaaaaaa-1111-1111-1111-111111111111';
const OTHER_WORKER = 'aaaaaaaa-2222-2222-2222-222222222222';
const LESSON = 'bbbbbbbb-0000-0000-0000-000000000001';
const INACTIVE_LESSON = 'bbbbbbbb-0000-0000-0000-000000000002';
const Q1 = 'cccccccc-0000-0000-0000-000000000001';
const Q2 = 'cccccccc-0000-0000-0000-000000000002';
let db: PGlite;

const as = async <T = Record<string, unknown>>(uid: string | null, sql: string, role = 'authenticated') => {
  const claims = JSON.stringify(uid ? { sub: uid, role } : { role });
  await db.exec(`SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return (await db.query<T>(sql)).rows; }
  finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`); }
};
const rpc = async <T = Record<string, unknown>>(uid: string | null, call: string, role = 'authenticated') =>
  (await as<{ r: T }>(uid, `SELECT ${call} AS r`, role))[0].r;
const apply = async () => { await db.exec(POLICY); await db.exec(QR_POLICY); };

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
    CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
      $$ SELECT string_to_array(name, '/') $$;
    GRANT USAGE ON SCHEMA auth, public, storage TO anon, authenticated, service_role;
    CREATE TYPE app_role AS ENUM ('admin','worker','customer');
    CREATE TYPE academy_status AS ENUM ('active','inactive');
    CREATE TYPE academy_progress_status AS ENUM ('started','completed');
    CREATE TABLE user_roles(user_id uuid, role app_role);
    CREATE TABLE workers(id uuid PRIMARY KEY, user_id text, upi_qr_url text);
    CREATE FUNCTION has_role(_user_id uuid, _role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO 'public' AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=_user_id AND role=_role) $$;
    CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path TO 'public' AS $$ SELECT public.has_role(auth.uid(), 'admin'::public.app_role) $$;
    CREATE FUNCTION current_worker_id() RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
      DECLARE v_worker_id uuid; BEGIN SELECT id INTO v_worker_id FROM public.workers WHERE user_id=auth.uid()::text LIMIT 1;
      RETURN v_worker_id::text; END $$;
    CREATE TABLE academy_lessons(id uuid PRIMARY KEY, status academy_status NOT NULL DEFAULT 'active');
    CREATE TYPE academy_target_type AS ENUM ('all','service','community','worker','city');
    CREATE TABLE academy_lesson_targets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lesson_id uuid NOT NULL,
      target_type academy_target_type NOT NULL, target_value text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE academy_quiz_questions(id uuid PRIMARY KEY, lesson_id uuid NOT NULL REFERENCES academy_lessons ON DELETE CASCADE,
      question_image_url text, question_text text, option_a_image_url text, option_b_image_url text,
      correct_option text NOT NULL DEFAULT 'A' CHECK (correct_option IN ('A','B')), voice_explanation_url text,
      display_order integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE academy_worker_progress(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), worker_id uuid NOT NULL,
      lesson_id uuid NOT NULL REFERENCES academy_lessons ON DELETE CASCADE, status academy_progress_status NOT NULL DEFAULT 'started',
      quiz_score numeric, started_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
      last_activity_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(worker_id,lesson_id));
    CREATE TABLE events_ingestion(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source text NOT NULL,
      event_time timestamptz DEFAULT now(), new_count integer DEFAULT 0, updated_count integer DEFAULT 0,
      error_count integer DEFAULT 0, notes text);
    CREATE TABLE faqs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), question text NOT NULL, answer text NOT NULL,
      is_active boolean NOT NULL DEFAULT true, sort_order integer NOT NULL DEFAULT 100, created_by uuid,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean NOT NULL DEFAULT false);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text NOT NULL, name text NOT NULL);
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA storage TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

    ALTER TABLE academy_lessons ENABLE ROW LEVEL SECURITY;
    ALTER TABLE academy_lesson_targets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE academy_quiz_questions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE academy_worker_progress ENABLE ROW LEVEL SECURITY;
    ALTER TABLE events_ingestion ENABLE ROW LEVEL SECURITY;
    ALTER TABLE faqs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Admins manage lessons" ON academy_lessons FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY "Workers view active lessons" ON academy_lessons FOR SELECT TO PUBLIC USING (status='active');
    CREATE POLICY "Admins manage lesson targets" ON academy_lesson_targets FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY "Workers view lesson targets" ON academy_lesson_targets FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY "Admins manage quiz" ON academy_quiz_questions FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY "Workers view quiz questions" ON academy_quiz_questions FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY "Admins manage progress" ON academy_worker_progress FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY "Admins view progress" ON academy_worker_progress FOR SELECT TO PUBLIC USING (is_admin());
    CREATE POLICY "Workers insert own progress" ON academy_worker_progress FOR INSERT TO authenticated
      WITH CHECK ((worker_id)::text=current_worker_id());
    CREATE POLICY "Workers update own progress" ON academy_worker_progress FOR UPDATE TO authenticated
      USING ((worker_id)::text=current_worker_id());
    CREATE POLICY "Workers view own progress" ON academy_worker_progress FOR SELECT TO authenticated
      USING ((worker_id)::text=current_worker_id());
    CREATE POLICY events_ingestion_public_read ON events_ingestion FOR SELECT TO anon,authenticated USING (true);
    CREATE POLICY admin_write_faqs ON faqs FOR ALL TO PUBLIC USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY faqs_admin_all ON faqs FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
    CREATE POLICY faqs_public_read ON faqs FOR SELECT TO anon,authenticated USING (is_active=true);
    CREATE POLICY public_read_faqs ON faqs FOR SELECT TO PUBLIC USING (true);
    CREATE POLICY worker_upi_qr_public_read ON storage.objects FOR SELECT TO PUBLIC USING (bucket_id='worker-upi-qr');
    CREATE POLICY worker_upi_qr_select_own ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id='worker-upi-qr' AND auth.uid()::text=(storage.foldername(name))[1]);
    CREATE POLICY worker_upi_qr_insert_own ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id='worker-upi-qr' AND auth.uid()::text=(storage.foldername(name))[1]);
    CREATE POLICY worker_upi_qr_update_own ON storage.objects FOR UPDATE TO authenticated
      USING (bucket_id='worker-upi-qr' AND auth.uid()::text=(storage.foldername(name))[1])
      WITH CHECK (bucket_id='worker-upi-qr' AND auth.uid()::text=(storage.foldername(name))[1]);
    CREATE POLICY worker_upi_qr_delete_own ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id='worker-upi-qr' AND auth.uid()::text=(storage.foldername(name))[1]);

    INSERT INTO user_roles VALUES ('${ADMIN}','admin'), ('${PRIVILEGED_ADMIN}','admin'),
      ('${WORKER_AUTH}','worker'), ('${OTHER_WORKER_AUTH}','worker'), ('${CUSTOMER}','customer');
    INSERT INTO workers(id,user_id) VALUES ('${WORKER}','${WORKER_AUTH}'), ('${OTHER_WORKER}','${OTHER_WORKER_AUTH}');
    INSERT INTO academy_lessons(id,status) VALUES ('${LESSON}','active'), ('${INACTIVE_LESSON}','inactive');
    INSERT INTO academy_lesson_targets(lesson_id,target_type,target_value) VALUES
      ('${LESSON}','worker','${WORKER}'), ('${LESSON}','community','synthetic-community');
    INSERT INTO academy_quiz_questions(id,lesson_id,question_text,correct_option,voice_explanation_url,display_order) VALUES
      ('${Q1}','${LESSON}','Choose safe option 1','A','private-explanation-1',1),
      ('${Q2}','${LESSON}','Choose safe option 2','B','private-explanation-2',2);
    INSERT INTO events_ingestion(source,notes) VALUES ('fixture-source','synthetic operational note');
    INSERT INTO faqs(question,answer,is_active) VALUES ('Published question','Published answer',true), ('Draft question','Draft answer',false);
    INSERT INTO storage.buckets VALUES ('worker-upi-qr',true);
    INSERT INTO storage.objects(bucket_id,name) VALUES
      ('worker-upi-qr','${WORKER_AUTH}/one.png'), ('worker-upi-qr','${WORKER_AUTH}/two.png'),
      ('worker-upi-qr','${OTHER_WORKER_AUTH}/three.png'), ('worker-upi-qr','legacy/four.png'), ('worker-upi-qr','legacy/five.png');
  `);
});
afterEach(async () => { await db.close(); });

describe('Phase 1 staged protections — isolated synthetic data', () => {
  it('reproduces the original direct-answer, draft-FAQ, metadata and public-QR exposure', async () => {
    expect((await as(null, `SELECT correct_option FROM academy_quiz_questions`, 'anon'))).toHaveLength(2);
    expect((await as(null, `SELECT question FROM faqs`, 'anon'))).toHaveLength(2);
    expect((await as(null, `SELECT source FROM events_ingestion`, 'anon'))).toHaveLength(1);
    expect((await as(null, `SELECT name FROM storage.objects WHERE bucket_id='worker-upi-qr'`, 'anon'))).toHaveLength(5);
  });

  describe('after the staged migration', () => {
    beforeEach(apply);

    it('anonymous, customer and worker direct queries cannot retrieve quiz answers', async () => {
      await expect(as(null, 'SELECT correct_option FROM academy_quiz_questions', 'anon')).rejects.toThrow(/permission denied/);
      expect(await as(CUSTOMER, 'SELECT correct_option FROM academy_quiz_questions')).toEqual([]);
      expect(await as(WORKER_AUTH, 'SELECT correct_option FROM academy_quiz_questions')).toEqual([]);
    });

    it('Admin authors and the internal service retain question and answer access', async () => {
      for (const uid of [ADMIN, PRIVILEGED_ADMIN]) {
        expect(await as(uid, 'SELECT correct_option FROM academy_quiz_questions ORDER BY display_order')).toEqual([
          { correct_option: 'A' }, { correct_option: 'B' },
        ]);
      }
      expect(await as(null, 'SELECT correct_option FROM academy_quiz_questions', 'service_role')).toHaveLength(2);
    });

    it('worker lesson delivery contains no answer or answer-revealing explanation', async () => {
      const result = await rpc<{ questions: Array<Record<string, unknown>> }>(WORKER_AUTH, `get_academy_lesson_quiz('${LESSON}')`);
      expect(result.questions).toHaveLength(2);
      for (const question of result.questions) {
        expect(question).not.toHaveProperty('correct_option');
        expect(question).not.toHaveProperty('voice_explanation_url');
      }
    });

    it('anonymous users, customers and Admins without a worker link cannot call learner delivery', async () => {
      await expect(rpc(null, `get_academy_lesson_quiz('${LESSON}')`, 'anon')).rejects.toThrow(/permission denied/);
      await expect(rpc(CUSTOMER, `get_academy_lesson_quiz('${LESSON}')`)).rejects.toThrow(/WORKER_REQUIRED/);
      await expect(rpc(ADMIN, `get_academy_lesson_quiz('${LESSON}')`)).rejects.toThrow(/WORKER_REQUIRED/);
    });

    it('inactive lessons cannot be used for answer delivery or submission', async () => {
      await expect(rpc(WORKER_AUTH, `get_academy_lesson_quiz('${INACTIVE_LESSON}')`)).rejects.toThrow(/LESSON_UNAVAILABLE/);
      await expect(rpc(WORKER_AUTH, `submit_academy_lesson_quiz('${INACTIVE_LESSON}','{}')`)).rejects.toThrow(/LESSON_UNAVAILABLE/);
    });

    it('the server scores submitted answers and reveals explanations only afterwards', async () => {
      const answers = `{"${Q1}":"A","${Q2}":"A"}`;
      const result = await rpc<{ score: number; correct_count: number; results: Array<Record<string, unknown>> }>(
        WORKER_AUTH, `submit_academy_lesson_quiz('${LESSON}','${answers}'::jsonb)`);
      expect(Number(result.score)).toBe(50);
      expect(result.correct_count).toBe(1);
      expect(result.results[0]).toMatchObject({ correct_option: 'A', selected_option: 'A', is_correct: true });
      expect(result.results[0]).toHaveProperty('voice_explanation_url');
      const progress = await as<{ status: string; quiz_score: string }>(WORKER_AUTH,
        `SELECT status,quiz_score FROM academy_worker_progress WHERE lesson_id='${LESSON}'`);
      expect(progress[0].status).toBe('completed');
      expect(Number(progress[0].quiz_score)).toBe(50);
    });

    it('missing, foreign, malformed and cross-lesson answers cannot create progress', async () => {
      for (const answers of ['{}', `{"${Q1}":"A","${Q2}":"C"}`, `{"${Q1}":"A","${Q2}":null}`, `{"${Q1}":"A","not-a-question":"B"}`]) {
        await expect(rpc(WORKER_AUTH, `submit_academy_lesson_quiz('${LESSON}','${answers}'::jsonb)`)).rejects.toThrow(/INVALID_ANSWERS/);
      }
      expect(await as(WORKER_AUTH, 'SELECT id FROM academy_worker_progress')).toEqual([]);
    });

    it('workers cannot directly insert or update their score; Admin and service access remain', async () => {
      await expect(as(WORKER_AUTH, `INSERT INTO academy_worker_progress(worker_id,lesson_id,status,quiz_score)
        VALUES ('${WORKER}','${LESSON}','completed',100)`)).rejects.toThrow(/row-level security/);
      await rpc(WORKER_AUTH, `submit_academy_lesson_quiz('${LESSON}','{"${Q1}":"A","${Q2}":"B"}'::jsonb)`);
      const updated = await as(WORKER_AUTH, `UPDATE academy_worker_progress SET quiz_score=0 WHERE lesson_id='${LESSON}' RETURNING id`);
      expect(updated).toEqual([]);
      expect(Number((await as(ADMIN, `SELECT quiz_score FROM academy_worker_progress WHERE lesson_id='${LESSON}'`))[0].quiz_score)).toBe(100);
      expect(Number((await as(null, `SELECT quiz_score FROM academy_worker_progress WHERE lesson_id='${LESSON}'`, 'service_role'))[0].quiz_score)).toBe(100);
    });

    it('only Admin and internal services can read ingestion metadata', async () => {
      await expect(as(null, 'SELECT source FROM events_ingestion', 'anon')).rejects.toThrow(/permission denied/);
      expect(await as(CUSTOMER, 'SELECT source FROM events_ingestion')).toEqual([]);
      expect(await as(WORKER_AUTH, 'SELECT source FROM events_ingestion')).toEqual([]);
      expect(await as(ADMIN, 'SELECT source FROM events_ingestion')).toEqual([{ source: 'fixture-source' }]);
      expect(await as(PRIVILEGED_ADMIN, 'SELECT source FROM events_ingestion')).toEqual([{ source: 'fixture-source' }]);
      expect(await as(null, 'SELECT source FROM events_ingestion', 'service_role')).toEqual([{ source: 'fixture-source' }]);
    });

    it('public roles see only active FAQs while Admin and services retain drafts', async () => {
      for (const [uid, role] of [[null, 'anon'], [CUSTOMER, 'authenticated'], [WORKER_AUTH, 'authenticated']] as const) {
        expect(await as(uid, 'SELECT question FROM faqs', role)).toEqual([{ question: 'Published question' }]);
      }
      for (const uid of [ADMIN, PRIVILEGED_ADMIN]) {
        expect(await as(uid, 'SELECT question FROM faqs ORDER BY question')).toEqual([
          { question: 'Draft question' }, { question: 'Published question' },
        ]);
      }
      expect(await as(null, 'SELECT question FROM faqs', 'service_role')).toHaveLength(2);
    });

    it('FAQ correction preserves public reads when anon cannot execute the Admin role check', async () => {
      await db.exec(`REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION is_admin() TO authenticated, service_role;`);
      await expect(as(null, 'SELECT question FROM faqs', 'anon')).rejects.toThrow(/permission denied/);

      await db.exec(FAQ_FIX);
      expect(await as(null, 'SELECT question FROM faqs', 'anon')).toEqual([{ question: 'Published question' }]);
      expect(await as(CUSTOMER, 'SELECT question FROM faqs')).toEqual([{ question: 'Published question' }]);
      for (const uid of [ADMIN, PRIVILEGED_ADMIN]) {
        expect(await as(uid, 'SELECT question FROM faqs ORDER BY question')).toEqual([
          { question: 'Draft question' }, { question: 'Published question' },
        ]);
      }
      expect(await as(null, 'SELECT question FROM faqs', 'service_role')).toHaveLength(2);

      await db.exec(FAQ_FIX_ROLLBACK);
      expect(await as(null, 'SELECT question FROM faqs', 'anon')).toHaveLength(2);
    });

    it('corrected FAQ policies preserve the full Admin publishing lifecycle only', async () => {
      await db.exec(`REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION is_admin() TO authenticated, service_role;`);
      await db.exec(FAQ_FIX);

      const created = await as<{ id: string }>(ADMIN,
        `INSERT INTO faqs(question,answer,is_active) VALUES ('Admin draft','Synthetic answer',false) RETURNING id`);
      expect(created).toHaveLength(1);
      const id = created[0].id;
      expect(await as(null, `SELECT question FROM faqs WHERE id='${id}'`, 'anon')).toEqual([]);

      expect(await as(PRIVILEGED_ADMIN,
        `UPDATE faqs SET question='Admin edited',is_active=true WHERE id='${id}' RETURNING id`)).toHaveLength(1);
      expect(await as(null, `SELECT question FROM faqs WHERE id='${id}'`, 'anon')).toEqual([{ question: 'Admin edited' }]);

      expect(await as(ADMIN, `UPDATE faqs SET is_active=false WHERE id='${id}' RETURNING id`)).toHaveLength(1);
      for (const [uid, role] of [[null, 'anon'], [CUSTOMER, 'authenticated'], [WORKER_AUTH, 'authenticated']] as const) {
        expect(await as(uid, `SELECT question FROM faqs WHERE id='${id}'`, role)).toEqual([]);
      }
      expect(await as(PRIVILEGED_ADMIN, `SELECT question,is_active FROM faqs WHERE id='${id}'`))
        .toEqual([{ question: 'Admin edited', is_active: false }]);

      await expect(as(CUSTOMER, `INSERT INTO faqs(question,answer) VALUES ('Unauthorized','No')`))
        .rejects.toThrow(/row-level security/);
      expect(await as(WORKER_AUTH, `UPDATE faqs SET is_active=true WHERE id='${id}' RETURNING id`)).toEqual([]);
    });

    it('staged lesson-target protection hides worker targeting while preserving Admin management', async () => {
      expect(await as(null, 'SELECT target_value FROM academy_lesson_targets', 'anon')).toHaveLength(2);
      await db.exec(TARGET_POLICY);

      await expect(as(null, 'SELECT target_value FROM academy_lesson_targets', 'anon')).rejects.toThrow(/permission denied/);
      expect(await as(CUSTOMER, 'SELECT target_value FROM academy_lesson_targets')).toEqual([]);
      expect(await as(WORKER_AUTH, 'SELECT target_value FROM academy_lesson_targets')).toEqual([]);
      for (const uid of [ADMIN, PRIVILEGED_ADMIN]) {
        expect(await as(uid, 'SELECT target_value FROM academy_lesson_targets')).toHaveLength(2);
      }
      expect(await as(null, 'SELECT target_value FROM academy_lesson_targets', 'service_role')).toHaveLength(2);

      const created = await as<{ id: string }>(ADMIN,
        `INSERT INTO academy_lesson_targets(lesson_id,target_type,target_value)
         VALUES ('${LESSON}','all',NULL) RETURNING id`);
      expect(created).toHaveLength(1);
      expect(await as(WORKER_AUTH,
        `UPDATE academy_lesson_targets SET target_value='forged' WHERE id='${created[0].id}' RETURNING id`)).toEqual([]);

      await db.exec(TARGET_ROLLBACK);
      expect(await as(null, 'SELECT target_value FROM academy_lesson_targets', 'anon')).toHaveLength(3);
    });

    it('QR objects are preserved privately with owner, Admin and service reads only', async () => {
      expect(await as(null, 'SELECT name FROM storage.objects', 'anon')).toEqual([]);
      expect(await as(CUSTOMER, 'SELECT name FROM storage.objects')).toEqual([]);
      expect(await as(WORKER_AUTH, 'SELECT name FROM storage.objects')).toHaveLength(2);
      expect(await as(OTHER_WORKER_AUTH, 'SELECT name FROM storage.objects')).toHaveLength(1);
      expect(await as(ADMIN, 'SELECT name FROM storage.objects')).toHaveLength(5);
      expect(await as(PRIVILEGED_ADMIN, 'SELECT name FROM storage.objects')).toHaveLength(5);
      expect(await as(null, 'SELECT name FROM storage.objects', 'service_role')).toHaveLength(5);
      expect((await db.query<{ public: boolean }>(`SELECT public FROM storage.buckets WHERE id='worker-upi-qr'`)).rows[0].public).toBe(false);
    });

    it('the QR safety guard stops if a new legacy image reference appears', async () => {
      await db.exec(`UPDATE workers SET upi_qr_url='https://example.invalid/qr.png' WHERE id='${WORKER}'`);
      await expect(db.exec(QR_POLICY)).rejects.toThrow(/QR_COMPATIBILITY_REVIEW_REQUIRED/);
      await db.exec('ROLLBACK');
      expect((await db.query<{ public: boolean }>(`SELECT public FROM storage.buckets WHERE id='worker-upi-qr'`)).rows[0].public).toBe(false);
    });

    it('targeted rollbacks restore only the prior policies and preserve content', async () => {
      await db.exec(ROLLBACK); await db.exec(QR_ROLLBACK);
      expect(await as(null, 'SELECT correct_option FROM academy_quiz_questions', 'anon')).toHaveLength(2);
      expect(await as(null, 'SELECT question FROM faqs', 'anon')).toHaveLength(2);
      expect(await as(null, 'SELECT name FROM storage.objects', 'anon')).toHaveLength(5);
      expect((await db.query<{ public: boolean }>(`SELECT public FROM storage.buckets WHERE id='worker-upi-qr'`)).rows[0].public).toBe(true);
    });
  });
});
