# Didi Now security corrections — end-to-end final report (16 Dec 2026)

Starting point: commit `29c510dd`, scan of 47 findings (2 error / 32 warn / 13 info),
255 database-linter security findings and 622 performance advisories.

## Result

| Measure | Before | After |
|---|---|---|
| Security scan findings | 47 (2 / 32 / 13) | **22 (2 / 8 / 12)** |
| Linter security findings | 255 | **185** |
| Functions without a fixed lookup path | 56 | **0** |
| Anonymous-callable SECURITY DEFINER functions | 20 | 13 (all intentional or self-guarded) |
| Exact duplicate indexes | 18 groups | 1 (constraint-backed, kept) |
| Unindexed foreign keys | 36 | 32 |

No booking, payment, payout, refund, upload or customer record was created during testing.

## Deployed to production this run (each verified immediately)

| # | Correction | Verification | Rollback |
|---|---|---|---|
| 1 | `admin-upload-qr` Edge Function: verified login + `is_admin()` before any privileged client; Zod validation; no phone/URL logging; response shape unchanged | Live: anonymous POST 401, GET 405, OPTIONS 200; 5 Deno tests | Redeploy previous source from git `HEAD~` |
| 2 | `get-worker-leaderboard`: removed unverified token decoding, phone lookup and the "fallback to any worker" path; identity from verified session only | Live: missing and forged tokens 401; 4 Deno `workerAuth` tests | Redeploy previous source |
| 3 | `report-missed-booking`: worker and user IDs now come from the verified session (supplied IDs ignored), dedupe scoped to own worker | Live: missing and forged tokens 401; 0 rows inserted | Redeploy previous source |
| 4 | `010` — fixed search path on 56 functions | Remaining 0; public startup config (17 keys) and flat-selection readers 200 | `010_*_ROLLBACK.sql` |
| 5 | `011` — removed signed-in reads of surge, dispatch and Start OTP configuration; Admin keeps full access | Anonymous 401 on all three; row counts and Start OTP fingerprint `c54456727a150880fb35211f3147974e` unchanged | `011_*_ROLLBACK.sql` |
| 6 | `012` — 4 foreign-key indexes added, 15 exact duplicate indexes dropped | 1 duplicate group remains (unique constraint, kept on purpose) | `012_*_ROLLBACK.sql` |
| 7 | `013` — removed direct API execute on 7 trigger functions | PGlite proof that triggers still fire; trigger behavior unchanged | Grants listed in `013` |

Earlier in this programme (already production-verified): `admin-token-health` Admin gate, quiz answer protection,
`events_ingestion` Admin-only, FAQ policy fix, `academy_lesson_targets`, `payout_notification_templates`,
Stage A readers `get_community_flats` / `get_public_app_config` (deployed from the Admin project).

## Remaining genuine risks (cannot be closed safely without an app release or owner decision)

| Risk | Why still open | What closes it |
|---|---|---|
| **`flats` publicly readable (error)** — 6,768 rows, no resident personal data, includes flat sizes | Current User App (`useFlats.ts`, `useFlatSize.ts`) reads the table directly; restricting now breaks registration and booking | User App release using `get_community_flats` + `get-my-flat-size`, then `007B` once old versions are retired |
| **`app_config` publicly readable (error)** — includes internal switches such as `bypass_worker_freshness_gate` | Current User App reads the whole row (`useAppConfigFlags.ts`, `useBookingPauseFlags.ts`) | User App release using `get_public_app_config`, then `008B` |
| Conflicting Admin privacy package (`admin_flats` view, `admin_private.app_operational_config`) | Lives in the Admin project; still exposes flat sizes | Admin removes it before `007B`/`008B` (guards refuse otherwise) |
| Paid-booking trigger trusts the supplied base price | Only service-role code can reach it today (not publicly exploitable); changing it touches pricing/payment code | Owner-approved server-side quote validation (material funds change) |
| `repair_worker_push_health` has no ownership check | Service-role only, no client caller — theoretical | Add ownership predicate when the Admin owner next touches it |
| Legacy public QR bucket (5 objects) | Worker `/admin-upload-qr`, Admin `WorkerQRUpload` and historical URLs depend on public URLs | Signed-image handoff in Admin + User App, then `002` |
| `dispatch-pending-bookings` source has no caller gate | Hosted version differs from this repo's copy; redeploying could break dispatch | Admin project owns it; add gate there |
| Supabase Auth settings: leaked-password protection off, long OTP expiry, Postgres patch | Dashboard settings, not reachable from here | Owner toggles in Supabase dashboard |

## Reviewed and kept (false positives or intentional, with evidence)

- `admin_set_payout_programme` — Admin role check, strict field allowlist, quoted identifiers, typed casts.
- `contact_leads`, `leads`, `callback_requests`, `faq_feedback` — write-only public forms; no public read.
- `banners`, `testimonials`, `app_bundles`, `settings`, `app_update_configs` — intentional public content/update metadata used by installed apps.
- Storage listing notices on `app-pdfs`, `legal-pdfs`, `ota-bundles`, `worker-photos` — public documents/images by design; no app lists them. Removing listing policies is possible later but offers little benefit and was left unchanged.
- 13 remaining anonymous SECURITY DEFINER functions — update decision, availability counts and client event reporting are required before login; `get_blocked_auto_cancels`, `get_most_requested_areas` enforce `is_admin()` internally.
- 24 "RLS enabled, no policy" tables — deny-all by design (service-role only).
- 142 signed-in SECURITY DEFINER functions, 160 RLS initplans, 400 overlapping policies — bulk rewrites would touch booking/payout/OTP paths; deferred deliberately.

## Tests

- Deno: 16 authorization tests (Admin token health 7, QR upload 5, worker auth 4) + type checks of all three deployed functions.
- PGlite: operational config access 3, search-path hardening 1, trigger-firing proof; earlier security suites unchanged.
- Worker App full regression suite: 166 files / 1,626 tests passed.

## Releases required (one consolidated list)

1. **User App (Android + iOS)**: ship the prepared `user-app-compatibility/` readers (flats, flat size, public config, booking pause). Needs your approval to publish.
2. **Admin Panel**: remove the conflicting privacy package, adopt `admin-compatibility/`, signed-image QR handoff.
3. **After the oldest installed User App uses the new readers**: run `007B`, `008B`, then `002` (QR) with their guards.
4. **Worker App**: no new Android build is needed for these security fixes (the earlier bank-scan build remains pending).
