# Scheduled Maid Start/End OTP discrepancy — read-only root cause

## Finding

The affected booking is **not** evidence of a Worker End-OTP race. It was completed through the separate **Admin OTP-completion override**, which verifies the four-digit closing code but does not require Start OTP verification.

Private booking identifier: `52113e88-548a-4836-aa4b-10531b8becc1`. Keep this identifier and the Admin/worker UUIDs out of public reports.

## Evidence timeline (UTC)

- Created as scheduled Maid at 2026-12-09 02:13:01; `start_otp_required=true`.
- Assigned/accepted at 04:20:07 through `accept_booking_authoritative`; current worker matches the Start-code issuance.
- Start code issued at 04:20:07. Five attempts were recorded; the last at 05:09:35 locked further Start attempts. `verified_at` and `verified_by_worker_id` remain null.
- No Start release exists. No `started` transition or `started_at` exists.
- At 05:32:29 the booking moved directly from `assigned` to `completed` with `completion_source=otp`, `completed_by=worker`, and matching completion/OTP timestamps.
- The same transaction recorded `booking_events.type=admin_completion` with an Admin UUID and `from_status=assigned`. Status history has the same Admin UUID, not the worker UUID.
- No transactional closing-verifier attempt or `closing_otp_attempts` row exists for this booking. Current Worker completions through `_closing_otp_verify_and_complete` write both.
- Worker heartbeat/offer evidence identifies installed app 10.0.07, but the Admin audit proves the Worker app was not the completion caller. App version is therefore context, not the cause.
- No function-edge request was found in the incident window. This is consistent with the Admin panel calling the RPC directly, although absent edge logs alone are not proof.

## Exact mechanism

Live `admin_complete_booking_with_otp(uuid,text)`:

1. Requires `public.is_admin()` and locks the booking row.
2. Compares the supplied closing OTP.
3. Accepts any status other than `completed`/`cancelled` with an assigned worker.
4. Writes `status=completed`, `completion_source=otp`, `completed_by=worker` without checking `start_otp_required`, `started_at`, current status `started`, or a verified Start row.

The current Admin `BookingsList.tsx` invokes this RPC directly. The current start guard deliberately permits an Admin completion when `OLD.status` is not `started`. The completion-lock trigger records `admin_completion` for that trusted Admin path.

The transactional Worker verifier is different: it refuses flagged bookings unless `started_at` exists and status is `started`. The closing-attempt migration was applied on 2026-12-07, before this incident, so the absence of its audit rows is meaningful evidence that the incident did not use that verifier.

## Subsequent modifications

Available audit rows share the completion timestamp; the Start row's last update is the earlier fifth attempt. No later Start release, Start verification, status transition, or timestamp-edit evidence was found. This establishes no observed later modification in the inspected audit tables, not a proof that every possible privileged manual change is logged.

## Required policy decision — not changed in this package

Choose and explicitly approve one Admin policy before release:

1. **Recommended:** Admin OTP completion must follow the same Start requirement as Worker completion. If Start cannot be completed operationally, require the existing audited Admin Start-release flow first, then complete through a path consistent with that release.
2. **Alternative:** retain an exceptional Admin override, but require an explicit reason, record `completion_source=admin`/`completed_by=admin`, and show it as an override rather than Worker OTP completion.

Do not backfill this booking's Start evidence, reset its OTP, or rewrite its existing completion record. Any corrective SQL must be a separate, fingerprint-guarded Admin migration with regression tests for flagged/unflagged bookings, Start release, reassignment, closing-attempt limits and payout read-only behavior. This investigation does not authorize that policy change.

## Release implication

Universal Start-before-End enforcement is **FAIL** until the Admin override policy is resolved and verified. Worker transactional closing concurrency is **PASS** in the deployed database/current Worker-serving Edge behavior; Admin override semantics remain a separate policy gap.
