-- PROPOSED STAGE B ONLY — NOT DEPLOYED.
-- Run only after the updated User App and Firebase-verified own-size endpoint
-- are released, and the oldest supported installed apps pass physical smoke tests.
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('public.get_community_flats(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'FLAT_STAGE_A_REQUIRED';
  END IF;
  IF to_regclass('public.admin_flats') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='flats' AND policyname='onboarding_read_active_flats') THEN
    RAISE EXCEPTION 'CONFLICTING_ADMIN_FLATS_PACKAGE';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='flats'
    GROUP BY table_name
    HAVING count(*) FILTER (WHERE column_name IN
      ('id','building_id','community_id','flat_no','display_name','flat_size','tower','floor','door','created_at','updated_at')) = 11
  ) THEN
    RAISE EXCEPTION 'FLATS_COLUMNS_CHANGED';
  END IF;
END
$guard$;

DROP POLICY IF EXISTS "Public read flats" ON public.flats;
DROP POLICY IF EXISTS "public_read_flats" ON public.flats;
DROP POLICY IF EXISTS "admin_manage_flats" ON public.flats;
CREATE POLICY "admin_manage_flats" ON public.flats
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Remove anonymous table reads only. Authenticated privileges remain unchanged;
-- the Admin policy above is their only base-table read/write policy.
REVOKE SELECT ON TABLE public.flats FROM PUBLIC, anon;

COMMIT;
