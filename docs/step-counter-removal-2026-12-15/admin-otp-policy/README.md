# Admin completion policy — staged, not applied

**16 December release hold:** The owner's final restriction is owner or explicitly authorized super Admin
accounts only for emergency overrides. This original SQL and UI patch permit any `admin` and are reference
preparation, **not deployable as-is**. Prepare and approve server-side restricted access in the actual Admin
project first; coordinate the OTP migration only when its real Panel integration is ready. Do not copy this
SQL into an automatic migration directory or execute it independently. Historical Admin completions must
not be relabelled emergency overrides without authoritative audit evidence. See `../admin/ADMIN-INTEGRATION-PROMPT.md`.

Owner decision, 15 December 2026. Fixes the gap found in `../otp-investigation/ROOT-CAUSE.md`
(Admin End-OTP completion skipped Start verification). Nothing here has been run against production.

## Policy

| Path | Who | Requirement | Recorded as |
|---|---|---|---|
| Worker completion | Worker app → transactional verifier | Verified Start (where required) + End OTP | `otp` / `worker` — **unchanged** |
| Normal Admin completion | `admin_complete_booking_with_otp` | Admin + verified Start (where required) + correct End OTP | `otp` / `worker` + `admin_completion` event — payout handling unchanged |
| Emergency override | new `admin_emergency_complete_booking` | Admin + reason (≥ 10 characters) + typed `EMERGENCY OVERRIDE` | `admin` / `admin`, row in `admin_completion_overrides`, `admin_completion` event with `emergency_override=true` |
| Old manual completion | `admin_set_booking_status(…,'completed')` by a signed-in Admin | — | **Refused**; server callers unchanged |
| Direct Admin table edit to `completed` | — | — | **Refused** unless made by one of the two functions above |

The override never writes `started_at`, never marks a Start OTP verified and never touches existing OTP rows.
It writes exactly the completion columns the previous manual Admin completion wrote, so downstream payout
handling for Admin completions is the same as before. A completed or cancelled booking is refused under a row
lock and `admin_completion_overrides.booking_id` is unique, so one booking cannot be completed or overridden twice.

The original package uses the existing `admin` role (4 accounts at preparation time). That is broader than
the owner's final requirement and must be replaced by approved restricted server authorization before deployment.

## Files

- `001_admin_completion_policy.sql` — one transaction, refuses to run unless all four production functions still
  match the fingerprints captured read-only on 15 Dec 2026.
- `001_admin_completion_policy_ROLLBACK.sql` — restores the four previous function bodies byte-for-byte and drops
  the override function. The override history table is kept.
- `002_admin_completion_policy_verification.sql` — read-only; every row must be `ok = true`.
- `baseline/` — exact production function bodies (read-only copies) used by the offline tests.
- `admin-ui/admin-completion-policy.patch` — Admin panel patch (applies after `../admin/retire-movement-ui.patch`).

## Guarded production fingerprints (md5 of trimmed definition)

| Function | Fingerprint |
|---|---|
| `admin_complete_booking_with_otp(uuid,text)` | `e108244677f1d77e1498d01579749083` |
| `admin_set_booking_status(uuid,text,text)` | `b728fd105ff582329bc03291530c9f5b` |
| `start_otp_bookings_guard()` | `236c438dd470237af8afd75e9c036c64` |
| `guard_booking_completion_lock()` | `02dd2248dd7553f2527334025b1f85f1` |
| `_closing_otp_verify_and_complete(uuid,uuid,text)` — not modified, checked after | `5e1dccfa0307c6301f4c2aa79b677f32` |

## Evidence

- `src/test/security/adminCompletionPolicy.test.ts` (Worker repo, isolated PostgreSQL): 16 tests. Reproduces the
  incident on the unmodified functions, then proves refusal without Start, normal completion after Start,
  unflagged and Start-released bookings unchanged, override validation/audit, no duplicate completion or payout
  row, closed manual/direct paths, unchanged Worker/server paths, Admin-only append-only history, and exact rollback.
- Admin private copy (snapshot `7fd5e01f` + movement patch + this patch): 810 Vitest tests, typecheck and build pass.
  This is preparation evidence, not production Admin integration.
- Production usage since the completion lock (7 Dec): one Admin completion event in total — the investigated booking.

## Rollout order

The following original sequence is on hold and applies only after the restricted authorization is prepared,
approved and the actual Admin Panel is ready. It is not permission to execute this broad-Admin SQL.

1. Apply `001_admin_completion_policy.sql`, then run `002_…verification.sql`.
2. Publish the Admin panel patch immediately after. Between the two, the old "Mark as Completed" button shows an
   error and the OTP dialog shows the server's Start message — nothing can be completed incorrectly.
3. Confirm on a test booking: OTP completion refused before Start, accepted after; override requires reason and phrase.

The investigated booking is left exactly as it is. No Start evidence is backfilled.
