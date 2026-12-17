# Login account precheck — compatibility and deployment

## Production audit (read-only, 17 December 2026)
- Authentication is Supabase Auth phone OTP (`signInWithOtp` / `verifyOtp`, type `sms`). Firebase remains push-only.
- The deployed `worker_phone_exists(text)` requires `verified_worker_phone_matches`; older installed apps therefore send and verify OTP before they can reject an unregistered account. The corrected app uses the staged precheck once installed.
- Authoritative account rows are `public.workers`; current login ownership is `workers.user_id = auth.uid()::text`, with `deleted_at IS NULL` required.
- Existing blocking behavior uses `is_blocked`; the approval helper treats `approval_status = 'suspended'` as restricted. Pending/rejected approval restricts work, not the ability to authenticate and see account/support state.
- Live aggregate: 51 non-deleted worker rows, all canonical `+91` format, no duplicate normalized phone groups. Four rows are blocked; no suspended rows were present. No worker records were read into the app or modified.

## Additive contract
`check_worker_login_eligibility(text)` is a stable, pinned-search-path, security-definer precheck for anon/authenticated callers. It validates +91/10-digit input, normalizes legacy stored formats by their last ten digits, ignores soft-deleted rows and returns only `{contract_version:1,status}` where status is `eligible`, `not_registered` or `restricted`. Duplicate phone groups fail closed if any matching row is blocked/suspended.

`get_my_login_eligibility()` is authenticated-only, accepts no identifiers and requires the session's verified phone. The live `admin_private.verified_worker_phone_matches(text)` definition was separately re-read: it requires `auth.uid()` to match an `auth.users` row with non-null `phone_confirmed_at` and an exact canonical normalized phone. The staged function calls its existing public wrapper. It first resolves the caller's own non-deleted `workers.user_id` row, never relinks by phone, reports a mismatched/other-login phone as `recovery_required`, and independently applies the same blocked/suspended rule. No OTP, profile, worker ID, customer data or admin information is returned.

Existing `worker_phone_exists`, `ensure_worker_profile`, registration, RLS, auth settings, signup, sessions, approval/dispatch and every booking/payment/payout function remain unchanged. Older installed apps retain their existing post-OTP check. New apps fail closed with one inline “Unable to check your account” Retry message and zero OTP requests until this contract is installed.

## Abuse and privacy boundary
The precheck intentionally reveals only the minimum registration/restriction status needed for the requested experience. It does not expose a profile, reason, account id or table. Phone-number enumeration cannot be eliminated while the product must distinguish unregistered numbers. Supabase's existing OTP provider limits still apply to SMS requests. No custom per-phone/IP request-metadata throttle is included: this backend has no standard rate-limiting primitive, and an ad-hoc store/cleanup policy requires separate owner approval. Do not describe the precheck itself as rate limited.

## Approval-gated installation
1. Obtain separate owner approval for `001_login_eligibility.sql`; implementation approval is not production execution approval.
2. Re-read the live schema and confirm both new function signatures are absent. Back up the migration and current schema. The migration aborts rather than overwriting either signature.
3. Apply only this additive transaction through the approved database migration workflow. Do not execute historical or unrelated staged migrations.
4. Verify anon minimal statuses, invalid-input refusal, legacy formats, soft-deleted rows, blocked/suspended restrictions, pending/rejected sign-in compatibility, own-session success, missing-link recovery, cross-account isolation and function privileges with isolated test accounts.
5. Verify registered sign-in, zero OTP on every refused/failed precheck, resend revalidation and a worker becoming restricted after OTP was sent. Do not use real workers or customer bookings.
6. Roll back with `ROLLBACK.sql` only after confirming the deployed definitions still carry the staged contract markers. Rollback removes only the two functions; new clients again fail closed and old clients keep their original behavior.

## Remaining deployment checks
Real SMS delivery/provider instrumentation and physical Android cold/warm/resume tests require authorized test numbers and devices. No production migration, function deployment, app publication or Mandatory Update activation has occurred.
