-- Backward-compatible hardening only: function bodies, arguments, grants and business rules are unchanged.
-- The live linter inventory contains exactly 56 SQL/PLpgSQL functions without an explicit search_path.
BEGIN;

DO $patch$
DECLARE
  expected_count integer;
  target_count integer;
  function_name text;
BEGIN
  SELECT count(*) INTO expected_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_language l ON l.oid = p.prolang
  WHERE n.nspname = 'public'
    AND l.lanname IN ('plpgsql', 'sql')
    AND p.proname NOT IN ('http_delete','http_get','http_head','http_header','http_patch','http_post','http_put')
    AND NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c WHERE c LIKE 'search_path=%'
    );

  IF expected_count <> 56 THEN
    RAISE EXCEPTION 'SEARCH_PATH_INVENTORY_CHANGED: expected 56, found %', expected_count;
  END IF;

  FOR function_name IN
    SELECT format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname = 'public'
      AND l.lanname IN ('plpgsql', 'sql')
      AND p.proname NOT IN ('http_delete','http_get','http_head','http_header','http_patch','http_post','http_put')
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c WHERE c LIKE 'search_path=%'
      )
    ORDER BY 1
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = pg_catalog, public, admin_private, extensions, pg_temp',
      function_name
    );
    target_count := coalesce(target_count, 0) + 1;
  END LOOP;

  IF target_count <> 56 THEN
    RAISE EXCEPTION 'SEARCH_PATH_PATCH_INCOMPLETE: expected 56, changed %', target_count;
  END IF;
END
$patch$;

COMMIT;
