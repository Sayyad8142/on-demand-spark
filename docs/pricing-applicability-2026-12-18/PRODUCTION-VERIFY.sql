-- SELECT-only audit after separately approved installation. No simulated worker identity.
SELECT jsonb_build_object(
  'reader_is_stable', p.provolatile = 's',
  'reader_is_definer', p.prosecdef,
  'reader_search_path', p.proconfig,
  'reader_has_service_metadata', position('slot_adjustments_by_service' IN pg_get_functiondef(p.oid)) > 0,
  'reader_md5', md5(pg_get_functiondef(p.oid)),
  'anon_rpc_execute', has_function_privilege('anon','public.get_my_service_pricing()','execute'),
  'authenticated_rpc_execute', has_function_privilege('authenticated','public.get_my_service_pricing()','execute'),
  'anon_private_schema_usage', has_schema_privilege('anon','worker_pricing_private','usage'),
  'wrapper_unchanged', md5(pg_get_functiondef('public.get_my_service_pricing()'::regprocedure)) = 'a9cea8371b4f4c8fdca3c65aacd54d34',
  'booking_pricing_unchanged', md5(pg_get_functiondef('public.enforce_booking_flat_size_and_price()'::regprocedure)) = 'ef4a0fc0a61ab4ec54e557a563690a2e',
  'payout_core_unchanged', md5(pg_get_functiondef('public._create_worker_payout_core(uuid,text)'::regprocedure)) = 'c48fceffca89d3195687c4ab7e5fdfa8'
) AS installation_check
FROM pg_proc p WHERE p.oid = 'worker_pricing_private.my_pricing_v1()'::regprocedure;
-- Each legitimately signed-in worker separately invokes get_my_service_pricing()
-- via their own app session. Check their associated communities and all legacy
-- prices against the pre-install reply; do not SET auth claims in production.
