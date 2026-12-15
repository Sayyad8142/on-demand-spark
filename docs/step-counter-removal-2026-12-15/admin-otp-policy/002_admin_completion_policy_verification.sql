-- READ ONLY. Run after 001_admin_completion_policy.sql. Every row must report ok = true.
SELECT 'admin_otp_enforces_start' AS check, pg_get_functiondef('public.admin_complete_booking_with_otp(uuid,text)'::regprocedure) LIKE '%START_OTP_REQUIRED%' AS ok
UNION ALL SELECT 'emergency_override_exists', to_regprocedure('public.admin_emergency_complete_booking(uuid,text,text)') IS NOT NULL
UNION ALL SELECT 'emergency_override_not_public', NOT has_function_privilege('anon', 'public.admin_emergency_complete_booking(uuid,text,text)', 'EXECUTE')
UNION ALL SELECT 'manual_completion_closed', pg_get_functiondef('public.admin_set_booking_status(uuid,text,text)'::regprocedure) LIKE '%requires the emergency override%'
UNION ALL SELECT 'start_guard_has_no_admin_bypass', pg_get_functiondef('public.start_otp_bookings_guard()'::regprocedure) NOT LIKE '%''started'' AND NOT public.is_admin()%'
UNION ALL SELECT 'lock_requires_override_record', pg_get_functiondef('public.guard_booking_completion_lock()'::regprocedure) LIKE '%recorded emergency override%'
UNION ALL SELECT 'override_table_rls', (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.admin_completion_overrides'::regclass)
UNION ALL SELECT 'override_table_append_only', EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.admin_completion_overrides'::regclass AND tgname = 'admin_completion_overrides_append_only')
UNION ALL SELECT 'worker_verifier_untouched', md5(regexp_replace(pg_get_functiondef('public._closing_otp_verify_and_complete(uuid,uuid,text)'::regprocedure), '\s+$', '')) = '5e1dccfa0307c6301f4c2aa79b677f32';
