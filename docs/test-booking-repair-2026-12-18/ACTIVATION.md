# Test Booking activation and rollback

Current source: **eligibility-corrected general-worker release candidate**. Hosted delivery: **OFF**. No deployment, SQL execution, FCM submission, publication or mandatory update was performed by this correction.

## Why delivery is off

- The client `PRACTICE_PUSH_ENABLED=true` prepares the approved release candidate but cannot override the server.
- The live `send-practice-notification` endpoint answered HTTP 503 `approval_required` to the explicit invalid-login refusal probe on 18 December 2026.
- The production practice journal remained at zero attempts. Firebase credential validity and phone receipt are not proven by that refusal.
- Secret values were neither read nor changed. A hosted-source backup attempt failed because this session has no authorized Supabase access token.

## Existing backend; no migration

Read-only production checks found `practice_push_attempts` with RLS enabled, no anonymous/authenticated table SELECT, service-role SELECT, and zero attempts. The claim/record functions are SECURITY DEFINER with a fixed `public` search path and service-role-only EXECUTE. The bounded Admin reader requires the admin role. Do not reapply the historical SQL.

The existing three-claims-per-rolling-hour rule remains unchanged. One outstanding attempt, duplicate protection, expiry and no automatic uncertain-delivery resend remain enforced.

## Corrected sender

Before any claim or Firebase contact, the staged sender now requires the verified account to be approved or covered by the existing legacy exemption, active, not blocked, not timed-blocked and not deleted. Pending, rejected, suspended, blocked, inactive, deleted, ambiguous and unknown states refuse safely. Eligibility is read again immediately before provider submission.

The client has no historical named-login/build-key gate. Optional server-side pilot settings remain available as a complete pair for controlled testing. With neither setting present, every eligible verified worker can use only that worker's own current active Android registration.

The client sends only `practice_id`, `expires_at` and the native current-token SHA-256. The server derives identity from Supabase Auth, checks account eligibility and real work twice, selects the current own-device token, claims the practice-only journal entry and sends one data-only `PRACTICE_BOOKING` message. The phone independently matches session, account, token fingerprint, expiry and real-work state.

## Approved controlled sequence

1. Back up the currently hosted function through an authorized owner workflow.
2. Confirm `PRACTICE_PUSH_SENDER=off` and deploy only the corrected self-contained staged sender.
3. With an authorized worker session and registered Android phone, use `validate` for Firebase validate-only testing. This delivers nothing; restore OFF on failure.
4. After validation passes, use `on` only for the bounded authorized pilot window and device. Restore OFF immediately afterward.
5. General-worker sending, web publication and Android release require the final rollout decision after physical evidence. Do not remove pilot settings or enable general sending before then.

See `ELIGIBILITY-ACTIVATION.md` for exact owner commands, configuration verification, general-worker activation and rollback. See `PHYSICAL-ANDROID.md` for the device matrix.

## Rollback

- Immediately restore `PRACTICE_PUSH_SENDER=off` to stop new sends. Already accepted FCM messages remain bounded by the 60-second expiry and phone checks.
- Restore the fresh backed-up hosted sender if source rollback is needed. Do not deploy any other function or treat repository source as a verified hosted backup.
- No database rollback is needed because this correction executes no SQL and changes no production business table. Do not drop the existing journal as part of a UI rollback.
