CREATE OR REPLACE FUNCTION public.get_my_service_pricing()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT worker_pricing_private.my_pricing_v1() $function$;
