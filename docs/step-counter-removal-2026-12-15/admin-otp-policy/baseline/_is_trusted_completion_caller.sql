CREATE OR REPLACE FUNCTION public._is_trusted_completion_caller()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    COALESCE(
      NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      NULLIF(current_setting('request.jwt.claim.role', true), '')
    ) = 'service_role'
    OR (
      NULLIF(current_setting('request.jwt.claims', true), '') IS NULL
      AND NULLIF(current_setting('request.jwt.claim.role', true), '') IS NULL
      AND session_user IN ('postgres', 'supabase_admin')
    )
    OR COALESCE(public.is_admin(), false);
$function$
