-- Reset only the explicit search_path installed by 010; preserve every function body and other setting.
BEGIN;

DO $rollback$
DECLARE
  target_count integer;
  function_name text;
BEGIN
  SELECT count(*) INTO target_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_language l ON l.oid = p.prolang
  WHERE n.nspname = 'public'
    AND l.lanname IN ('plpgsql', 'sql')
    AND p.proname NOT IN ('http_delete','http_get','http_head','http_header','http_patch','http_post','http_put')
    AND p.proconfig @> ARRAY['search_path=pg_catalog, public, admin_private, extensions, pg_temp']::text[];

  IF target_count <> 56 THEN
    RAISE EXCEPTION 'SEARCH_PATH_ROLLBACK_INVENTORY_CHANGED: expected 56, found %', target_count;
  END IF;

  FOR function_name IN
    SELECT format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname = 'public'
      AND l.lanname IN ('plpgsql', 'sql')
      AND p.proname NOT IN ('http_delete','http_get','http_head','http_header','http_patch','http_post','http_put')
      AND p.proconfig @> ARRAY['search_path=pg_catalog, public, admin_private, extensions, pg_temp']::text[]
    ORDER BY 1
  LOOP
    EXECUTE format('ALTER FUNCTION %s RESET search_path', function_name);
  END LOOP;
END
$rollback$;

COMMIT;
