-- PROPOSED STAGE A ONLY — NOT DEPLOYED.
-- Adds the customer-safe configuration reader without changing existing access.
-- The canonical row is the oldest singleton, matching booking-pause enforcement.
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.app_config') IS NULL THEN
    RAISE EXCEPTION 'APP_CONFIG_MISSING';
  END IF;
  IF to_regprocedure('public.get_public_app_config()') IS NOT NULL THEN
    RAISE EXCEPTION 'PUBLIC_CONFIG_READER_ALREADY_EXISTS';
  END IF;
END
$guard$;

CREATE FUNCTION public.get_public_app_config()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'enable_pay_after_service', c.enable_pay_after_service,
    'bookings_paused', c.bookings_paused,
    'bookings_paused_message', c.bookings_paused_message,
    'scheduled_bookings_paused', c.scheduled_bookings_paused,
    'support_phone', c.support_phone,
    'min_user_version_code', c.min_user_version_code,
    'min_user_version_name', c.min_user_version_name,
    'latest_version_name', c.latest_version_name,
    'user_update_message', c.user_update_message,
    'play_store_url_user', c.play_store_url_user,
    'force_update', c.force_update,
    'update_title', c.update_title,
    'soft_update_message', c.soft_update_message,
    'soft_update_enabled', c.soft_update_enabled,
    'ios_store_url', c.ios_store_url,
    'release_notes', c.release_notes,
    'updated_at', c.updated_at
  ) INTO v_result
  FROM public.app_config c
  ORDER BY c.created_at ASC
  LIMIT 1;
  RETURN coalesce(v_result, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_app_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_app_config() TO anon, authenticated, service_role;

COMMIT;
