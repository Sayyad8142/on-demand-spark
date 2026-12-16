# Standalone prompt for the Didi Now Admin project (final — 16 Dec 2026)

Paste the text below into the Admin project ("Didi Now Dashboard") and attach the files from
`DIDI-NOW-ADMIN-HANDOFF-2026-12-16.zip`. The Worker project cannot change the Admin project.

---

Apply three owner-approved changes from the attached package. Work from the current Admin source; the package was
prepared against revision `7fd5e01f`. If a patch no longer applies cleanly, rebase only the described change.
Do not change earnings, commission, Cashfree, payout or provider code. Do not run database migrations, deploy
functions or publish without my explicit approval for each.

The production score policy, movement-penalty retirement, diagnostic thresholds and all-worker recalculation
were completed on 16 December 2026 in Worker commit `8b227ec9`. Never execute or repeat any score migration,
historical correction or recalculation. Keep manual availability, slots, dispatch, Worker OTP flows and notifications unchanged.

**1. Remove movement UI — `admin/retire-movement-ui.patch`**
Remove movement badges, live step counts, movement warnings, subscriptions and debug panels from Dashboard, Live
Bookings, Booking Detail and Bookings List. Show the authoritative lifecycle via `bookingLifecycle.ts` /
`BookingLifecycleBadge` (Assigned, Accepted, Awaiting Start OTP, Service started · Awaiting End OTP, Completed),
using real booking status and verified timestamps. Missing movement data must never be shown as inactivity,
no-show or failure. Keep availability, dispatch, scoring and genuine customer/Admin incidents unchanged.

**2. Admin completion policy — `admin-otp-policy/`**
Use `admin-ui/admin-completion-policy.patch` after patch 1 as preparation, not a ready-to-deploy release:
- "Complete Job with OTP" keeps calling `admin_complete_booking_with_otp`; show the returned
  `START_OTP_REQUIRED` message instead of a generic error.
- "Mark as Completed" in Booking Detail becomes "Complete without End OTP (emergency)". It must call
  `admin_emergency_complete_booking(p_booking_id, p_reason, p_confirmation)` with a mandatory reason
  (≥ 10 characters) and the typed phrase `EMERGENCY OVERRIDE`. Never call
  `admin_set_booking_status(…, 'completed')` from the Admin panel again.
- Show completed bookings closed this way as "Admin emergency override — no End OTP", never as an OTP completion.
- Keep `admin-otp-policy/001_admin_completion_policy.sql` outside automatic migration paths and **on hold**.
  Its original `admin`-role emergency authorization is too broad: overrides must be restricted to the owner or
  explicitly authorized super Admin accounts. Inspect the actual server permission model. If no suitable
  permission exists, prepare a least-privilege access-control proposal and ask me to approve it before execution.
  Do not grant every Admin, infer authority from an email/name, or rely on a hidden button for security.
- Gate the emergency UI using the same verified permission, and enforce it in the emergency RPC and audit reads.
  Test permitted/ordinary Admin/worker/anonymous callers, permission revocation, invalid reason/confirmation,
  concurrent repeats, append-only history and normal Start/End verification. Never fabricate Start evidence.
- Keep the OTP migration on hold until the actual signed-in Admin screens are ready. Then present the coordinated
  Admin release/migration plan with fresh fingerprints, backup/targeted rollback evidence and the restricted
  permission for my approval. Regenerate types after approved execution; remove the new RPC's `as any`.
- Use authoritative override audit evidence for the new emergency label. Historical `completion_source='admin'`
  alone does not prove an emergency override or absence of End OTP: preserve history and label it neutrally
  when the old record lacks evidence. Do not backfill reasons, OTP records or start timestamps.
- Never backfill Start OTP verification or `started_at` for any booking.

**3. Cashfree test correction — `admin/cashfree-test/` (test file only)**
Replace `supabase/functions/_shared/cashfree-beneficiary_test.ts` with the supplied file (or apply the patch).
It asserts the real request order `GET by id → GET by account+IFSC → POST → GET by id`, reuse of an existing
verified beneficiary without a POST, and Admin review on a name mismatch. Do not edit
`cashfree-beneficiary.ts` or any payment source.

**Then run and report actual counts:** frontend tests, production build, typecheck and the full Edge test suite
(`deno test --allow-all` in `supabase/functions`). Preparation results on a private copy were 810 frontend tests,
build and typecheck passing, and 192 Edge tests passing / 0 failing / 12 ignored — treat those as a reference,
not as certification of the real project. Do not repeat disposable-copy tests. Check the actual signed-in Admin
screens and isolated/non-paying completion scenarios; never initiate real transfers or payouts. Report only
new changes, actual checks and remaining approval gates. Do not deploy obsolete Worker heartbeat/completion/
watchdog copies; preserve transactional completion, authenticated heartbeat and the observe-only disabled watchdog.
