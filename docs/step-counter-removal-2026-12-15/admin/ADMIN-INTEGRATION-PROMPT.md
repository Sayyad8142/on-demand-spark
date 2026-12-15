# Standalone prompt for the Didi Now Admin project (final — 15 Dec 2026)

Paste the text below into the Admin project ("Didi Now Dashboard") and attach the files from
`DIDI-NOW-FINAL-IMPLEMENTATION-PACKAGE.zip`. The Worker project cannot change the Admin project.

---

Apply three owner-approved changes from the attached package. Work from the current Admin source; the package was
prepared against revision `7fd5e01f`. If a patch no longer applies cleanly, rebase only the described change.
Do not change earnings, commission, Cashfree, payout or provider code. Do not run database migrations, deploy
functions or publish without my explicit approval for each.

**1. Remove movement UI — `admin/retire-movement-ui.patch`**
Remove movement badges, live step counts, movement warnings, subscriptions and debug panels from Dashboard, Live
Bookings, Booking Detail and Bookings List. Show the authoritative lifecycle via `bookingLifecycle.ts` /
`BookingLifecycleBadge` (Assigned, Accepted, Awaiting Start OTP, Service started · Awaiting End OTP, Completed),
using real booking status and verified timestamps. Missing movement data must never be shown as inactivity,
no-show or failure. Keep availability, dispatch, scoring and genuine customer/Admin incidents unchanged.

**2. Admin completion policy — `admin-otp-policy/`**
Apply `admin-ui/admin-completion-policy.patch` after patch 1:
- "Complete Job with OTP" keeps calling `admin_complete_booking_with_otp`; show the returned
  `START_OTP_REQUIRED` message instead of a generic error.
- "Mark as Completed" in Booking Detail becomes "Complete without End OTP (emergency)". It must call
  `admin_emergency_complete_booking(p_booking_id, p_reason, p_confirmation)` with a mandatory reason
  (≥ 10 characters) and the typed phrase `EMERGENCY OVERRIDE`. Never call
  `admin_set_booking_status(…, 'completed')` from the Admin panel again.
- Show completed bookings closed this way as "Admin emergency override — no End OTP", never as an OTP completion.
- Add `admin-otp-policy/001_admin_completion_policy.sql` as a migration **only after I approve its execution**;
  it refuses to run if the four guarded functions differ from the fingerprints in `admin-otp-policy/README.md`.
  Regenerate Supabase types afterwards and remove the `as any` on the new RPC call.
- Never backfill Start OTP verification or `started_at` for any booking.

**3. Cashfree test correction — `admin/cashfree-test/` (test file only)**
Replace `supabase/functions/_shared/cashfree-beneficiary_test.ts` with the supplied file (or apply the patch).
It asserts the real request order `GET by id → GET by account+IFSC → POST → GET by id`, reuse of an existing
verified beneficiary without a POST, and Admin review on a name mismatch. Do not edit
`cashfree-beneficiary.ts` or any payment source.

**Then run and report actual counts:** frontend tests, production build, typecheck and the full Edge test suite
(`deno test --allow-all` in `supabase/functions`). Preparation results on a private copy were 810 frontend tests,
build and typecheck passing, and 192 Edge tests passing / 0 failing / 12 ignored — treat those as a reference,
not as certification of the real project. Check the real signed-in Admin screens after merging.
