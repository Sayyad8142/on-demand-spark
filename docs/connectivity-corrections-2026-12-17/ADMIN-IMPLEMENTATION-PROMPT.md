# Didi Now Admin — coordinated worker connectivity installation (master OFF)

Implement this in **Didi Now Dashboard**, project `3c4d97b3-11f3-418d-b4d4-faec01b035de`, not in the Worker project. Worker corrections are under `docs/connectivity-corrections-2026-12-17/`. The 17 December audit used Dashboard snapshot `e5f795a5`; obtain the latest source before implementing. Preserve all subsequently approved changes.

## Non-negotiable restrictions

Do not publish, enable Mandatory Update, activate reminders, send to real workers, change booking dispatch/acceptance/availability/OTP/scoring/payments/payouts or reinterpret existing delivery-health fields. Keep the reminder master **OFF** throughout installation and testing. Obtain separate production execution approval for migrations and Edge deployment. Use isolated fixtures or explicitly authorized test workers/devices only. Do not copy Worker repository functions over shared Admin functions.

## 1. Verify current state and baselines

Read actual definitions/grants/RLS/triggers and query current cron/HTTP/function execution evidence. Export private baselines and prepare targeted rollback before any execution. Compare deployed source with latest Admin source for `worker-heartbeat`, `worker-boot-ping`, `fcm-keepalive`, `send-fcm`, `run-reconnect-reminders`, `_my_worker_id`, `record_verified_app_open`, token triggers and `repair_worker_push_health`.

Audit source dependencies in Admin: `supabase/functions/fcm-keepalive/index.ts`, `supabase/functions/send-fcm/index.ts`, `supabase/functions/run-reconnect-reminders/index.ts`; prepared lifecycle SQL under `docs/reconnect-reminder-2026-12-08/admin/` where present. Resolve exact paths in this project rather than guessing. Prior Worker preparations in `docs/reconnect-reminder-2026-12-08/` are historical references, **not installation-ready**: they infer recovery from worker timestamps, include unknown openings and mix token-missing with logout. Supersede these unsafe assumptions.

## 2. Original observed opening contract

Review and adapt Worker `001_observed_activity.sql`. Add `worker_foreground_open_events(event_id, worker_id, observed_at, received_at)` and `worker_foreground_activity(worker_id,last_observed_open_at,last_open_received_at,last_event_id)`. Each new table needs explicit grants, RLS and Admin/own-worker SELECT only; workers never directly write these tables.

RPC `record_verified_app_open_observed(_observed_at timestamptz,_event_id uuid) -> {success,observed_at,received_at,code?}` uses verified `auth.uid()` and own nondeleted worker only. Validate original observation (not future >5m, not older than 7d), reject changed/cross-worker replay, preserve receipt on duplicate, advance summary only for newer observed time. No worker ID argument. Keep existing `record_verified_app_open()` signature for older apps but label its data receipt-time/legacy; do not treat it as original observed-time evidence or backfill the new table. Unknown opening remains unknown. Do not add background tracking. Dates reported by a client are observations, not tamper-proof security facts.

## 3. Device-registration ownership/fencing compatibility plan

Install a protected device-registration ledger with worker, installation UUID, **server-issued lease**, session identity, lease issue/retire times, token fingerprint (raw token only in restricted sender storage), platform and registration observation/receipt timestamps. Installation UUID alone is not identity or permission to replace a device.

Define `register_my_fcm_device(_installation_id uuid,_token text)` matching the staged Worker client. Verify JWT and own worker. The initial lease may be claimed only by a newly authorized sign-in session / explicitly approved device transfer, not by reopening an older already-authenticated phone. Bind server-side to the JWT session identifier and current active lease. Rotation and resume can update only that lease. Reject retired installations, stale sessions and delayed attempts after transfer. The initial acquisition must be implemented server-side with this exact Worker signature; do not add an unimplemented lease argument to the Worker call. The no-lease/reinstall/device-transfer outcome must require authenticated acquisition or authorized recovery, not automatic takeover. Return `{success,contract_version:'worker-connectivity-v2',installation_id,lease_id,registered_at,code?}`; never token values. Return a terminal code for a retired device so it does not endlessly retry.

Coordinate **all** writers before turning on `DEVICE_REGISTRATION_V2_ENABLED`: web `syncTokenToBackend`, native `MyFirebaseService.onNewToken`, `BackendSync` heartbeat/boot paths, Admin token triggers and legacy `fcm_tokens` writes. Preserve installed-client booking delivery. Never restrict old writers until the compatibility/release plan has been separately approved. Conditional logout retires only the caller's lease/token; an old phone must not clear a newer phone's registration. Securely distinguish `logged_out`, `missing_token`, `invalid_token`, `notifications_denied`, `unreachable` using new connectivity state rather than changing old scoring fields. Temporary Firebase failures do not retire a token; UNREGISTERED/NOT_FOUND can. SENDER_ID_MISMATCH is a configuration incident, not automatically an invalid device. INVALID_ARGUMENT is token-invalid only when the Firebase response explicitly identifies the token. Registration is never proof of receipt.

## 4. Reminder lifecycle (additive v2)

Install/configure `reconnect_reminder_config`, `worker_reconnect_reminders`, `worker_reconnect_reminder_events`, `worker_reconnect_followups`, `maintenance_job_heartbeats`. Keep new config enabled=false. Extend existing names safely where present rather than overwriting incompatible tables. Every reminder ID is bound to exactly one worker and target installation/lease at reservation. Store event ID, event type, original observed timestamp, server received timestamp and source separately. Enforce unique reminder+installation+event (first observation retained), idempotent event UUID, allowed order/correlation and reject cross-worker/device/event replay. Never cascade-delete evidence for rollback.

RPC `report_reconnect_reminder_event_v2(_reminder_id uuid,_event text,_observed_at timestamptz,_event_id uuid,_installation_id uuid) -> {success,suppress,contract_version:'worker-connectivity-v2',installation_id,code?}`. Resolve caller through JWT/own worker and active target lease, not supplied worker IDs. Worker sends:
- `device_received` — captured at native message arrival before deferred identity lookup.
- `overlay_displayed` or `notification_displayed` — only after successful presentation API.
- `button_clicked` — tap/open action, not an app opening.
- `notification_dismissed` — explicit native delete intent; auto-cancel on opening is not dismissal.
- `app_reopened` — authenticated visible React app after actual unlocked focused foreground observation.
- `token_synchronized` — registration evidence only, verify against matching server registration/lease; unchanged healthy tokens may have no new event.
- `failed`, `expired` — non-success evidence.

Native queue is account-scoped, max200, 7-day age, max3 HTTP attempts, no background service or polling; it may lose evidence at logout, force-stop or uninstall. Return 4xx for terminal invalid events, not a generic 200 `success:false` that looks accepted. Reject implausible original times without replacing them with receipt time. Receipt display verdict must fail closed when master OFF, current activity supersedes send, device retired, or worker has live/assigned/ongoing booking/OTP/offer. Reminders never enter booking OfferQueue/ACK/acceptance paths.

`subsequent_device_ack` / `connectivity_verified` are **server-derived only**: join a later real authenticated FCM device-receipt/notification ACK on the exact same installation+lease after confirmed opening and usable registration. Existing aggregate `workers.last_notification_received_at`, heartbeat timestamps, token timestamps, Firebase acceptance and button clicks cannot establish this. Do not alter existing booking delivery fields or scoring. If existing ACK contracts have no device/lease ID, preserve them and report recovery **unknown** until a separately approved additive ACK compatibility contract is installed; never fabricate a success rate.

## 5. Reservation and sending

First reminder only after 72h since a **known original observed** foreground open. Repeat <= once per72h. 10:00 inclusive–18:00 exclusive Asia/Kolkata. Retain worker/Admin pause, approved/active/nondeleted/unblocked/nonsuspended account, logged-in lease, saved real slots in next7 days, and no active/assigned/ongoing job or pending OTP/offer. Unknown opening does not become inactive merely because rollout happened. Missing/invalid token gets deduped Admin follow-up (not a push); logged-out accounts get their own category, not repeated connectivity attempts. Never change availability.

Reserve atomically under worker/lease row lock, recheck eligibility, cooldown and master before reservation and again immediately before send; unique reservation prevents overlapping cron duplication. Record reserved/attempted/Firebase accepted/device observed as separate states. Set finite expires_at (3h, cap6h); retries retain same reminder ID, target lease and original expiry. Bounded temporary-error backoff (e.g. 30s/2m/5m, max3 retries); recheck actual activity/booking/lease before every retry. Stop for permanent invalid token, configuration errors, expiry, pause/masterOFF or confirmed opening. Firebase acceptance is not delivery.

Data-only reminder FCM: type RECONNECT_REMINDER, worker_id, reminder_id, sent_at, expires_at, target installation/lease. Sender uses preferred language en/hi/te. Worker uses optional existing overlay, standard notification fallback, channel reconnect_reminder, Open Didi Now App action, no full-screen intent or permission prompt. Clear reminder-only overlay/card on actual opening and yield immediately to booking/OTP.

## 6. Fix scheduler and verify execution

Cron `fcm-keepalive-job` was active `*/30 * * * *` but used `YOUR_PROJECT_REF` and got DNS failures despite SQL succeeded. Correct through the actual Admin environment/project URL; use secret-managed caller authorization verified in the handler, never a frontend/service-role caller key or public unauthenticated send endpoint. Keep existing keepalive semantics only after compatibility audit. Never put credentials in the report.

Install reminder scheduler only with owner-approved execution, e.g. every30m; handler reads OFF master and exits before send. Track cron submission/request ID, HTTP status/error, actual function started/completed, selected/reserved/attempted/accepted and failure counts under one run ID. Observe `net._http_response` and actual function ledger, not just cron.job_run_details.status='succeeded'. Health flags for missing/stale successful completed run and HTTP failures must be scoped to this job, not all HTTP requests in the project. Keep UTC scheduler and explicit IST window comparison. Provide exact job names/frequency and last successful HTTP+handler completion evidence after installation.

## 7. Admin visibility and accurate statistics

Admin-only dashboard: known/unknown original open, received time, inactive hours, login/device lease, missing/invalid/config-error token categories (fingerprints only), notification permission if actually observed, last/count reminder, reservation/send/FCM-accept/device-receive/display/click/dismiss/open/token/ACK separately, connectivity unknown/verified, follow-up and scheduler health. Original timestamps remain visible when upload is delayed. No sensitive tokens/session keys.

Define statistics with denominators and observation windows: eligible known inactive, reserved, accepted, device received, displayed, clicked, genuinely reopened, usable same-device registration, subsequent same-device ACK verified, follow-up unresolved, unknown/no evidence. Unknown devices are not failures or successes. Count one reminder/device, not raw event uploads. Partial metrics remain labelled; do not infer recovery from token_updated_at.

## 8. Test and controlled activation gates

Offline isolated regression tests:72h boundary/cooldown,10/18IST, unknown openings, pause/slots/booking/OTP, concurrent reservations and send/open race, original-time replay/out-of-order, cross-account/device, retired device delayed callback, reinstall and lease acquisition, expired-session refresh, logout old-device conditional cleanup, temporary/permanent/config FCM errors, no false delivery/recovery, HTTP-vs-cron health, old installed app signatures and unchanged dispatch/health/scoring.

Physical authorized Samsung/Redmi/Realme/Oppo/Vivo matrix: cold/warm/tap/dismiss/locked/recents-removed/background/offline→online/reboot/battery saver/permission denied/overlay denied/force-stop/token rotation/account switch. No real customers/offers/financial transactions. Use Worker DEVICE-CHECKLIST.md. Report untested scenarios pending; Android force-stop, denied permission, offline/Play Services/OEM deep sleep cannot be bypassed reliably.

Return exact modified files/functions/SQL, before/after, tests, compatibility/rollback, scheduler execution evidence, remaining risks and readiness. Master stays OFF until installed contracts, all token writers/leases, device-specific ACK compatibility, authorized device evidence and separate activation approval are complete. No Worker publication or Mandatory Update activation.
