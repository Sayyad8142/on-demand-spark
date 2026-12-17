# Compatibility and activation gates

## Production remains untouched

Read-only checks on17December confirm reminder config/records, original-time activity, event-v2 and device-registration RPCs are absent. No migration, Edge deployment, production records or scheduler were changed. New reminder display calls v2 and fails closed; absent backend therefore cannot activate reminders. Diagnostics web/native gates remain false. Client capability remains true (as before); it is not the production master switch.

## Worker contracts

| Contract | Worker behavior now | Installation requirement |
|---|---|---|
| Existing booking, heartbeat, boot and notification ACK | Existing semantics preserved | Do not overwrite shared functions |
| `record_verified_app_open()` no args | Kept on server for older apps, not called by this new hook | Legacy receipt-time evidence remains distinct |
| `record_verified_app_open_observed(_observed_at,_event_id)` | Original foreground time/id,6s bound, two retries2/5s, no receipt-time fallback | Additive tested SQL; execution approval required |
| `report_reconnect_reminder_event_v2(_reminder_id,_event,_observed_at,_event_id,_installation_id)` | Authenticated own reminder, native3s HTTP limits, bounded evidence queue; display requires v2 contract and matching installation | Admin lifecycle/lease/master verdict implementation required |
| `register_my_fcm_device(_installation_id,_token)` | New branch OFF; existing registration path compare-and-swap and account abort protection | Server-issued session-bound lease and all-writer compatibility plan before enabling |

## What client protection can and cannot guarantee

- Serialized token writes, current-Firebase comparison, account-generation aborts, compare-and-swap and conditional pending-token clearing prevent overlapping/replayed local work from blindly replacing a newer registration. Healthy unchanged tokens do not rewrite timestamps. Same invalid cached token is not reactivated.
- The compatibility path is **not a cross-device lease**. A still-authenticated old phone can read the newest registration and attempt a later write; native heartbeat/boot paths and legacy Admin triggers are existing writers. No frontend-only change can provide permanent cross-device fencing against those writers. Admin contract must coordinate them before activation.
- A request already committed before cancellation cannot be undone by abort. All writes still use JWT/RLS and own user; delayed completion is discarded locally. Old-phone logout must be conditional on active lease in Admin v2. Legacy global one-worker logout behavior is retained, not misrepresented as fixed cross-device cleanup.
- The new Android opening hook requires `AuthBridge.confirmForegroundOpen` to attest an unlocked/focused activity. Older APKs without that method cannot record new verified opening evidence through an OTA-only web update; use a signed native release and retain legacy-labelled observations. Booking/authentication paths remain unchanged.
- New original-time data is in separate additive tables, not retroactively substituted into legacy receipt-time fields. No fabricated timestamps/backfill. New scheduler must select known original-time openings only. A new app on an unupgraded backend does not update the old receipt-time open field; missing contract is an explicit rollout blocker.
- Token retrieval is not delivery. `token_synchronized` is evidence only after actual write/readback; healthy unchanged token has no new timestamp. Backend must derive usable registration from matching current lease rather than require an artificial token rewrite.
- Reminder-specific later device ACK correlation is a backend dependency. Existing worker-wide last-notification fields cannot prove same-device recovery. No booking ACK or health/scoring field was extended or reinterpreted here.
- A failed identity/display verdict suppresses presentation; event retry does not replay the overlay. Sender retry/cooldown is an Admin responsibility.
- Queued evidence is finite and best-effort (max200,7days,max3 sends; no continuous background service). Logout clears account evidence; uninstall/force-stop can lose it. No success statistic may assume all events arrive.

## Installation/rollback order

1. Baseline and backup in Admin; adapt audited current tables/functions. Test SQL and all sender/device/legacy contracts offline.
2. Obtain explicit execution approval. Install additive original-time/lifecycle/device infrastructure with master OFF. Install secure scheduled handler returning OFF before sends. Verify actual HTTP and function completion.
3. Coordinate session-bound registration leases across Worker/web/native/Admin token writers; retain installed clients, never alter dispatch/availability/scoring. Separately approve any writer-lock or ACK extension.
4. Signed authorized physical pilot only. Confirm en/hi/te, device/account fences, booking/OTP priority, actual observed times and original-time statistics. Do not send to real workers.
5. Request activation approval only after all gates pass. No publication/Mandatory Update approval implied.
6. Rollback: master OFF, stop new scheduler only, retain ledgers and current tokens, restore recorded Admin baselines and previous signed Worker release if needed. `ROLLBACK.sql` only revokes new ingestion; old installations remain supported. Never run old destructive December8 rollback over this package.
