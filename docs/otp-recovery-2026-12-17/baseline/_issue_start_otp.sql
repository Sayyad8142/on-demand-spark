CREATE OR REPLACE FUNCTION public._issue_start_otp(p_booking_id uuid, p_worker_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 10000)::text, 4, '0');
  v_salt text := encode(extensions.gen_random_bytes(16), 'hex');
  v_ttl int := COALESCE((SELECT ttl_minutes FROM public.start_otp_config), 720);
BEGIN
  INSERT INTO public.booking_start_otps AS o
    (booking_id, code_hash, code_salt, code_enc, issued_for_worker_id, issued_at, expires_at)
  VALUES (p_booking_id, public._start_otp_hash(v_code, v_salt), v_salt,
          extensions.pgp_sym_encrypt(v_code, public._start_otp_key()), p_worker_id, now(),
          now() + make_interval(mins => v_ttl))
  ON CONFLICT (booking_id) DO UPDATE SET
    code_hash = EXCLUDED.code_hash, code_salt = EXCLUDED.code_salt, code_enc = EXCLUDED.code_enc,
    issued_for_worker_id = EXCLUDED.issued_for_worker_id, issued_at = EXCLUDED.issued_at,
    expires_at = EXCLUDED.expires_at, attempts = 0, last_attempt_at = NULL, locked_at = NULL,
    verified_at = NULL, verified_by_worker_id = NULL, updated_at = now();
END $function$;
