-- READ-ONLY verification for proposed Stage A + Stage B. Expected: every ok=true.
WITH checks(label, ok) AS (
  VALUES
    ('flat public reader exists', to_regprocedure('public.get_community_flats(uuid,uuid)') IS NOT NULL),
    ('flat reader contains no size/detail projection', NOT EXISTS (
      SELECT 1 FROM pg_proc WHERE oid='public.get_community_flats(uuid,uuid)'::regprocedure
        AND (prosrc ILIKE '%flat_size%' OR prosrc ILIKE '%tower%' OR prosrc ILIKE '%floor%' OR prosrc ILIKE '%door%')
    )),
    ('flat reader filters active communities', EXISTS (
      SELECT 1 FROM pg_proc WHERE oid='public.get_community_flats(uuid,uuid)'::regprocedure AND prosrc ILIKE '%is_active%'
    )),
    ('legacy public flat policies removed', NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='flats'
        AND policyname IN ('Public read flats','public_read_flats')
    )),
    ('flat Admin policy is authenticated only', EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='flats'
        AND policyname='admin_manage_flats' AND roles='{authenticated}'::name[] AND cmd='ALL'
    )),
    ('anonymous flat table SELECT revoked', NOT has_table_privilege('anon','public.flats','SELECT')),
    ('public flat reader remains executable', has_function_privilege('anon','public.get_community_flats(uuid,uuid)','EXECUTE')),
    ('public config reader exists', to_regprocedure('public.get_public_app_config()') IS NOT NULL),
    ('public config has exactly 17 allowlisted keys', (SELECT count(*) FROM jsonb_object_keys(public.get_public_app_config())) = 17),
    ('public config excludes internal fields', NOT (public.get_public_app_config() ? ANY(ARRAY[
      'id','created_at','bypass_worker_freshness_gate','enable_bank_payout_details','disable_online_payments',
      'worker_support_phone','min_worker_version_code','latest_worker_version_name','play_store_url_worker'
    ]))),
    ('legacy public config policies removed', NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='app_config'
        AND policyname IN ('Public can read app_config','app_config_authenticated_read')
    )),
    ('config Admin read is authenticated only', EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='app_config'
        AND policyname='app_config_admin_read' AND roles='{authenticated}'::name[] AND cmd='SELECT'
    )),
    ('config Admin update is authenticated only', EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='app_config'
        AND policyname='app_config_admin_update' AND roles='{authenticated}'::name[] AND cmd='UPDATE'
    )),
    ('anonymous config table SELECT revoked', NOT has_table_privilege('anon','public.app_config','SELECT')),
    ('public config reader remains executable', has_function_privilege('anon','public.get_public_app_config()','EXECUTE'))
)
SELECT label, ok FROM checks ORDER BY label;
