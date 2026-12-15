# Reviewed Admin Edge replacement package

Preparation only. Do not deploy without separate owner approval.

## Provenance

Copied from the latest accessible Didi Now Dashboard read-only snapshot, revision `7fd5e01f`, on 15 December 2026. These files stay outside `supabase/functions` so they cannot auto-deploy from Worker.

| Function/source | SHA-256 | Evidence |
|---|---|---|
| `complete-booking-with-otp/index.ts` | `b3032c884c4e9fe1dfd3b0a3e567db9a79f0e4bd83419d1fec067862ae199601` | Current deployed logs contain the reviewed `[CLOSING_OTP] verdict` and `[BOOKING_STATUS_AFTER]` sequence for a real Worker completion. Exact deployed numeric version/source hash remains unavailable. |
| `worker-heartbeat/index.ts` | `eef9467c2ae51a31cf67d1a32978d9dc889bae67f3df084570855b02e3ac8a0b` | Empty JSON to the deployed endpoint returns 400 `invalid_request`, matching the reviewed Zod validation; the obsolete Worker copy instead requests `worker_id`. Live authorized token-repair logs are present. Exact deployed numeric version/source hash remains unavailable. |
| `worker-health-watchdog/index.ts` | `76533428a9b567dd274e48a893c92a90a833a9088d37c8e055e559c4797250a1` | Admin source is observe-only. Live cron is inactive and no recent function logs were returned. Deployed source/caller parity is not proven; do not invoke the unknown live function because the obsolete Worker copy can pause workers. |
| `_shared/worker-owner-auth.ts` | `01f2fa09512bd04eafad26e23607ea825d7b703b9d96956ff6456e36874478c6` | Session-derived `workers.user_id` plus exact own worker ID; internal service caller support. |
| `_shared/dispatch-caller-auth.ts` | `631e6e90bcce2a753d0004d6672f81378c7bf78f537e1242d31849813e67249e` | Required by the observe-only watchdog. |
| `_shared/alert-sender-auth.ts` | `130044d46b5aa2fce1c29d8415f1914e07f7d375d01d47d6d9a79c799f41751b` | Required shared caller classification. |
| `_shared/caller-auth.ts` | `4ef6f1d06a41d7c6339eb8f98074e05f8fa111d2c2bd462fe6e8e6c1129fceab` | Required Admin/service verification. |

## Deployment safety

Worker deploy folders and config entries for `complete-booking-with-otp`, `worker-heartbeat` and `worker-health-watchdog` are removed. All three are listed under `admin_owned_never_deploy`; the deployment guard test also rejects config entries. Removing repository copies does not delete or alter deployed functions.

A read-only CLI source-export attempt could not run because this workspace has no Supabase management access token; no source was retrieved and no credential was requested or printed. If fresh deployed-source export proves drift, apply this package from the Admin project after backup and approval. Do not deploy the watchdog merely to resolve absence of logs: its production scheduler is disabled. Verify current dependencies and Admin revision again before any deployment.

## Validation

All three entry points pass `deno check`. Static package regression tests pin hashes and safety markers. No endpoint deployment, wrong-worker mutation test, OTP submission or availability-changing call was performed.
