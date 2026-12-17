-- STAGED ROLLBACK — review the live definitions before use.
-- Removes only the additive login-eligibility contract. No worker or auth data is changed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

do $$
begin
  if to_regprocedure('public.check_worker_login_eligibility(text)') is not null
    and position('LOGIN ELIGIBILITY CONTRACT V1' in pg_get_functiondef(to_regprocedure('public.check_worker_login_eligibility(text)')) ) = 0 then
    raise exception 'LOGIN_PRECHECK_ROLLBACK_BASELINE_CHANGED';
  end if;
  if to_regprocedure('public.get_my_login_eligibility()') is not null
    and position('OWN VERIFIED LOGIN ELIGIBILITY CONTRACT V1' in pg_get_functiondef(to_regprocedure('public.get_my_login_eligibility()')) ) = 0 then
    raise exception 'LOGIN_RECHECK_ROLLBACK_BASELINE_CHANGED';
  end if;
end $$;

drop function if exists public.check_worker_login_eligibility(text);
drop function if exists public.get_my_login_eligibility();
commit;
