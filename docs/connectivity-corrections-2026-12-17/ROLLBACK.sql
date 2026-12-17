-- AFTER separate approval: keep all evidence; stop new v2 ingestion only.
-- First disable reminder master and unschedule ONLY the new reminder job in Admin.
-- Revert Worker App to previous reviewed release if necessary. Never delete tokens/activity/history.
begin;
revoke execute on function public.record_verified_app_open_observed(timestamptz,uuid) from authenticated;
commit;
-- Admin-owned device/event/scheduler rollback must use that installation's recorded baselines.
-- Do not execute the December 8 rollback; it predates this additive compatibility contract.
