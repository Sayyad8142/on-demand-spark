# Test Booking activation and rollback

Current state: **OFF**. No deployment, SQL execution, FCM submission, publication or mandatory update is authorized by this preparation.

## Why it is off

- The normal app has `PRACTICE_PUSH_ENABLED=false`.
- The live `send-practice-notification` endpoint answered HTTP 503 `approval_required` to anonymous and invalid-token probes on 18 December 2026.
- The server has an explicit `PRACTICE_PUSH_SENDER` setting; its value was not read. The live refusal proves delivery is off, not that Firebase credentials work.
- Firebase service-account and pilot setting names exist. Values were neither read nor changed.

## Existing backend; no migration

Read-only production checks found `practice_push_attempts` with RLS enabled, no anonymous/authenticated table SELECT, service-role SELECT, and zero attempts. The claim/record functions are SECURITY DEFINER with a fixed `public` search path and service-role-only EXECUTE. The bounded Admin reader requires the admin role. Do not reapply the historical SQL.

The existing three-claims-per-rolling-hour rule is an already-approved ad-hoc, per-login practice safeguard. This repair does not add a general backend rate-limiting primitive or change that rule.

## Approval sequence

1. **Source/deployment approval:** review the self-contained staged sender under `docs/test-booking-training-2026-11-11/sender/staged/send-practice-notification/`. Back up the currently hosted function. Deploy only that function, initially with `PRACTICE_PUSH_SENDER=off`. No other function or SQL is in scope.
2. **Validate-only approval:** with an authorized worker session and that worker's registered Android phone, temporarily use `validate`. This asks Firebase to validate credentials/message without delivery. Restore `off` in the same controlled window. Provider validation is not phone receipt.
3. **Bounded real-delivery approval:** only after validation passes, approve `on` for a named test window and phone. Keep any approved pilot login/token-fingerprint pair in place for a one-phone pilot. Restore `off` afterward.
4. **General-worker release approval:** the staged sender supports every verified worker's own current device only when both optional pilot restrictions are absent. Removing those restrictions, setting the normal app's approved sending flag, setting the server `on`, publishing web assets and releasing Android are separate owner decisions. Never silently remove the current pilot restrictions.

The client sends only `practice_id`, `expires_at` and the native current-token SHA-256. The server derives the worker from Supabase Auth, selects that worker's active Android token, checks real work twice, claims the existing practice-only journal entry and sends one data-only `PRACTICE_BOOKING` message. The phone independently matches session, account, token fingerprint, expiry and real-work state.

## Rollback

- Immediately restore `PRACTICE_PUSH_SENDER=off` to stop new sends. Already accepted FCM messages remain bounded by the 60-second expiry and phone checks.
- Restore the backed-up hosted sender if source rollback is needed. Do not deploy any other function.
- Keep the normal app `PRACTICE_PUSH_ENABLED=false`; restore the previous frontend/native practice files and produce a new Android package if native rollback is required.
- No database rollback is needed because this repair executes no SQL and changes no production business table. Do not drop the existing journal as part of a UI rollback.
