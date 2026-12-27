-- NOT INSTALLED. Private isolated target only; baseline signature confirmed in source.
-- Save pg_get_functiondef and ACL of the original before owner-approved installation.
BEGIN;
DO $$ BEGIN
 IF current_setting('didi.approved_isolated_staging',true) IS DISTINCT FROM 'mandatory-bank-v1' THEN RAISE EXCEPTION 'isolated_staging_required';END IF;
 IF public.worker_provider_operation_allowed('cashfree','register') OR public.worker_provider_operation_allowed('razorpayx','register') THEN RAISE EXCEPTION 'registration_controls_must_be_off';END IF;
END $$;
ALTER FUNCTION public.register_worker_v2(text,text,text,text,text,text,text,text[],text,text) SET SCHEMA onboarding_private;
REVOKE ALL ON FUNCTION onboarding_private.register_worker_v2(text,text,text,text,text,text,text,text[],text,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.register_worker_v2(p_full_name text,p_phone text,p_account_holder text,p_account_number text,p_confirm_account_number text,p_ifsc text,p_bank_name text,p_service_types text[],p_community text,p_upi_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE='28000';END IF;
 IF public.worker_provider_operation_allowed('cashfree','register') OR public.worker_provider_operation_allowed('razorpayx','register') THEN RAISE EXCEPTION 'registration_controls_must_be_off';END IF;
 PERFORM public.rpd_validate_onboarding_bank(jsonb_build_object('holder',p_account_holder,'account',p_account_number,'confirmation',p_confirm_account_number,'ifsc',p_ifsc,'bankName',p_bank_name));
 RETURN onboarding_private.register_worker_v2(p_full_name,p_phone,p_account_holder,p_account_number,p_confirm_account_number,p_ifsc,p_bank_name,p_service_types,p_community,p_upi_id);
END $$;
REVOKE ALL ON FUNCTION public.register_worker_v2(text,text,text,text,text,text,text,text[],text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_worker_v2(text,text,text,text,text,text,text,text[],text,text) TO authenticated;
COMMIT;
