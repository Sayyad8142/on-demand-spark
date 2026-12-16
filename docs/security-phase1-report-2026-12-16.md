# Phase 1 focused security corrections — 16 December 2026

## Current consolidated production tracker

| Target | Current status | Independent evidence |
| --- | --- | --- |
| `admin-token-health` | Secured before the controlled deployment; not redeployed | Anonymous 401, unsupported method 405; seven Deno authorization tests |
| Quiz answers | Deployed and resolved | Anonymous table/RPC denial; reviewed server-scoring functions and Admin/service grants live |
| `events_ingestion` | Deployed and resolved | Anonymous denial; Admin-only policy and service access live |
| FAQs | Corrected fix deployed and resolved | Anonymous active reads 200/four rows; inactive reads zero; only active-public and Admin policies remain |
| `academy_lesson_targets` | **Resolved and production-verified** | `005` deployed; anonymous HTTP 401, Administrator policy and service access remain, table still empty; scanner omission was not treated as resolution |
| `payout_notification_templates` | **Resolved and production-verified** | `006` deployed; Admin-only read remains, all 57 rows and their fingerprint are unchanged, service-only rendering permissions remain |
| Legacy QR storage | **Unresolved and retained** | Public bucket/five objects unchanged; current upload/export and historical public-URL dependencies remain |

Latest fresh scan: **47 findings — 2 errors, 32 warnings, 13 info**. No finding was dismissed or manually marked fixed. The two errors are confirmed read exposures with undeployed two-stage `007`/`007B` and `008`/`008B` packages. Full current classifications are in `security-phase1-2026-12-16/production/consolidated-security-tracker.md`; the latest compatibility preparation and verification are in `security-phase1-2026-12-16/production/public-access-preparation-final-report.md`.

## Original 51-finding source-phase snapshot

The sections below preserve the original 51-finding investigation and source-package classifications. Where they say “staged”, “awaiting approval” or “not deployed”, the current tracker above supersedes that historical status.

The original fresh scan at **11:03 UTC** returned **51 active findings: 3 error, 34 warning, 14 info**. Nine storage rows consolidate into four bucket-level groups, so those 51 rows represented 46 technical groups. No finding was ignored or dismissed during that source phase.

Source packages: `docs/security-phase1-2026-12-16/`. The earlier verification remains at `docs/security-verification-2026-12-16.md`; completed OTP and production score work was not repeated.

## Phase 1 corrections implemented in source

| Area | Correction now in source | Isolated result | Production status |
|---|---|---|---|
| `admin-token-health` | Verifies the bearer session and caller-scoped `is_admin()` before constructing a service-role client. Browser diagnostic sends its session token. Invalid filters fail before privileged reads. | **7 Deno tests passed**: anonymous, customer, worker, ordinary Admin, privileged Admin, internal/unverified service, role-check failure and input handling. | Deploy `admin-token-health` after approval. The currently deployed old handler remains vulnerable. |
| Quiz answers | Staged safe lesson-delivery RPC, server-scored submission RPC, no learner base-table answer access, and no direct learner score/completion writes. Admins/services retain authoring and management. | **14 PGlite tests passed** across all requested roles, including direct queries, safe fields, scoring, invalid/cross-lesson answers and rollback. | Apply `001_quiz_events_faq.sql` after approval; future Academy client must use the RPCs before content is added. |
| Ingestion metadata | Staged Admin/service-only `events_ingestion` reads. | Same 14-test suite: anonymous/customer/worker denied; both Admin levels and service allowed. | Included in approved `001`; no app change expected. |
| FAQ publication | Staged removal of the overlapping unrestricted read; active-only public policy and Admin draft access remain. | Same suite: public roles see only active content; Admins/services see drafts. | Included in approved `001`; current User App uses local static FAQs and needs no change. |
| Legacy QR images | Staged private bucket, removal of public enumeration/read, preserved owner policies and objects, Admin read, rollback and a compatibility guard. | Synthetic five-object fixture preserved all objects; anonymous/customer/other-worker denied, owner/Admin/service allowed. | **Hold `002` until the Admin/User signed-image handoff is complete or QR upload is disabled.** |

No new User or Worker AAB is required for the token-health, quiz, ingestion or FAQ corrections by themselves. The QR handoff requires an Admin web deployment and a User App source update/new User AAB if its native readers change; no Worker AAB is required for storage restriction. A future Worker Academy UI would naturally be included in a future Worker AAB, but the database protection itself does not require one.

## QR dependency investigation

Live evidence remains five historical objects, zero `workers.upi_qr_url` values and 51 workers with other legacy UPI fields. No object content or private filename was read.

Actual source dependencies:

- Admin `WorkerQRUpload.tsx` calls `admin-upload-qr` and renders its returned public URL.
- User App `ActiveBookingCard.tsx` and `BookingCard.tsx` read `upi_qr_url`; `WorkerQrModal.tsx` renders it.
- Current Worker source has no active `worker-upi-qr` reader and active UPI collection remains removed.
- `admin-upload-qr` still constructs public URLs in source. An invalid-token **GET** returned deployed **405 Method not allowed**; no upload or mutation was attempted. Its POST authorization and signed-image behavior are therefore source-only evidence, not deployed verification.

Required correction before `002`: store object keys rather than permanent public URLs, return short-lived signed URLs to authorized Admin previews, and add owner/customer authorized reads. Customer access must derive from the verified session and a booking linking that customer to the selected worker. Do not accept an arbitrary object key or expose service credentials. The migration stops if any new `upi_qr_url` appears before execution.

## Further investigation only — no implementation

### Server pricing, paid quotes, wallet-only and mixed payments

The current User App source still independently recomputes Maid and Bathroom prices, discounts and slot adjustments, saves the exact intent, verifies ownership/provider evidence and atomically handles wallet-only/mixed payments. The relevant live wallet/mixed RPCs remain service-role-only.

A fresh disposable run passed **106 tests, 0 failures, 376 assertions** across seven quote, paid-booking, wallet, checkout and UI files. No real order, payment, wallet mutation, booking or dispatch occurred.

The remaining issue is defense in depth, not a demonstrated public underpayment: the live paid-booking database trigger checks component arithmetic but trusts the supplied base instead of independently recalculating it. Proposed correction: one authoritative versioned server quote function whose saved component breakdown is required by every paid insertion, including old committed checkout snapshots. Do not route clients through the older wallet RPC or change pricing, discounts, refunds, commissions or payouts under this task.

### Cross-user push ownership

`repair_worker_push_health(uuid,text)` remains service-role-only. The prepared heartbeat calls `authorizeWorkerOwner`, verifies the bearer, resolves `workers.user_id`, requires the requested worker ID to match and excludes deleted workers. Internal service-key use is an explicit separate branch.

Deployed malformed heartbeat behavior agrees with schema validation, but deployed worker-A-versus-worker-B ownership remains unverified without two synthetic staging sessions. Proposed checks: A cannot repair B, A can repair A, service tasks retain intended access, RPC errors are checked before success logging, and unchanged tokens do not erase genuine failure evidence. No source or production change was made.

### Remaining Edge authorization findings

| Endpoint | Verified deployed evidence | Source-only issue and proposed correction |
|---|---|---|
| `report-missed-booking` | Prior anonymous empty request reached 400 validation; no write attempted. | No caller verification before diagnostic insert. Verify the worker token and derive identity server-side; reject caller-supplied foreign worker/user IDs. |
| `get-worker-leaderboard` | Malformed token returns 401. | Source decodes unverified claims and can fall back to an arbitrary active worker. Verify with Auth `getUser`, remove preview/phone fallbacks, then resolve only the caller's worker. |
| `dispatch-pending-bookings` | Not invoked because it immediately mutates dispatch state. | Source has no caller check. Require the intended service credential before creating the service client or changing requests; preserve cron behavior in staging tests. |
| `admin-upload-qr` | Invalid-token GET returns 405; no POST attempted. | Source has no Admin check before service-role upload/profile writes. Add caller-scoped Admin verification and signed-image handling as part of the QR handoff. |
| `create-razorpay-order` | Missing/invalid token rejected with 401. | Current independent quote logic passed isolated tests; no new authorization gap confirmed. |
| `create-paid-booking` | Missing token 401; invalid token rejected with a 500 error response. | Rejection is verified; normalize invalid-token status to 401 separately. No valid payment request attempted. |
| `worker-heartbeat` | Malformed request returns 400. | Prepared ownership guard reviewed; deployed cross-user case still needs synthetic staging identities. |

### Excluded User App UI test

`@tanstack/react-query` was already declared in the User App package and lockfile. The read-only snapshot simply had no installed modules. Two other test files also contained absolute paths from their original sandbox. In a disposable copy, installing locked dependencies and correcting only those disposable absolute paths allowed all seven suites—including `maid-quote-refresh.test.ts`—to pass. The UI file itself passed **9/9 tests**. This was a test-environment issue, not an application defect; no dependency or User App source change is proposed.

## All 51 findings

**Classification terms:** “Confirmed” means the exposure or defect was demonstrated. “Theoretical” means a hardening concern without a demonstrated exploit. “Intentional/false positive” means the flagged access matches the content's purpose or the scanner implied a different operation. “Duplicate” refers to overlapping storage policies, not dismissal; the underlying group remains listed.

### Database configuration — 22 rows

The 21 search-path subjects verified previously are `check_expired_assignments`, `create_admin_email_user`, `get_app_setting`, `get_available_workers_by_rating`, `get_booking_assignment_status`, `get_booking_status`, `handle_expert_booking_response`, `handle_expired_assignments`, `handle_worker_response`, `notify_pushcut_new_booking`, `run_scheduled_prealerts`, `send_real_fcm_notification`, `simple_assign_to_next_worker`, `test_booking_assignment_system`, `test_complete_booking_system`, `test_fcm_notification`, `trigger_booking_assignment`, `update_expert_availability`, `update_support_thread_on_message`, `update_worker_fcm_token`, and `worker_respond_to_booking`. Generic scan rows are identified below by their ID suffix where the scanner did not supply a subject name.

| # | Finding name | Severity | Classification | Root cause | Correction implemented or proposed | Test result | Remaining risk | Production requirement | New User/Worker AAB? |
|---|---|---|---|---|---|---|---|---|---|
| 04 | Caller input shapes `admin_set_payout_programme` commands | Warning | Theoretical; guarded, not confirmed injection | Dynamic SQL, but Admin check, setting allowlist, `%I`, typed casts and parameters present | No payout change; optional static SQL only under separate payout approval | Live body/grants reviewed | Defense-in-depth only | Separate reviewed payout DB change if desired | No/No |
| 05 | A database function could run someone else's code — `074cdd…` | Warning | Theoretical | Mutable definer search path | Pin exact overload to `pg_catalog,public` and qualify dependencies | Public EXECUTE/schema-CREATE denied; not exploited | No demonstrated public exploit | Separate exact-overload DB migration | No/No |
| 06 | `update_worker_fcm_token` could run someone else's code | Warning | Theoretical | Same | Same; test token writers | Same | Same | Same | No/No |
| 07 | A database function could run someone else's code — `20dc80…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 08 | A database function could run someone else's code — `354fd7…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 09 | A database function could run someone else's code — `3f191b…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 10 | `create_admin_email_user` could run someone else's code | Warning | Theoretical | Same | Same; test Admin account creation | Same | Same | Same | No/No |
| 11 | A database function could run someone else's code — `450641…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 12 | A database function could run someone else's code — `4e8d9b…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 13 | `get_booking_status` could run someone else's code | Warning | Theoretical | Same | Same; test booking readers | Same | Same | Same | No/No |
| 14 | `get_app_setting` could run someone else's code | Warning | Theoretical | Same | Same; test config readers | Same | Same | Same | No/No |
| 15 | `run_scheduled_prealerts` could run someone else's code | Warning | Theoretical | Same | Same; test scheduled alerts | Same | Same | Same | No/No |
| 16 | `handle_worker_response` could run someone else's code | Warning | Theoretical | Same | Same; test offer responses | Same | Same | Same | No/No |
| 17 | A database function could run someone else's code — `b1aaf8…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 18 | A database function could run someone else's code — `b4a2bf…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 19 | A database function could run someone else's code — `bd929f…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 20 | `worker_respond_to_booking` could run someone else's code | Warning | Theoretical | Same | Same; test offer responses | Same | Same | Same | No/No |
| 21 | `check_expired_assignments` could run someone else's code | Warning | Theoretical | Same | Same; test expiry without live dispatch | Same | Same | Same | No/No |
| 22 | A database function could run someone else's code — `e0bbad…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 23 | A database function could run someone else's code — `ea500b…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |
| 24 | `test_fcm_notification` could run someone else's code | Warning | Theoretical | Same | Same; no push test | Same | Same | Same | No/No |
| 25 | A database function could run someone else's code — `ff68d8…` | Warning | Theoretical | Same | Same | Same | Same | Same | No/No |

### Table RLS and Auth — 17 rows

| # | Finding name | Severity | Classification | Root cause | Correction implemented or proposed | Test result | Remaining risk | Production requirement | New User/Worker AAB? |
|---|---|---|---|---|---|---|---|---|---|
| 01 | Anyone can read every record in `flats` | Error | Pending deployment; confirmed catalogue exposure, resident PII not established | Two overlapping public reads on the base table | Stage A five-field active-community RPC; Firebase-verified own-size function; Stage B removes public base reads | Seven PGlite tests plus User ownership/registration regressions pass | Public until coordinated native release and Stage B | Apply Stage A, release User/Admin compatibility source, verify oldest installed apps, then approve Stage B | User web+Android/iOS yes / current Worker no |
| 02 | Anyone can see phone numbers in `app_config` | Error | Pending deployment; support-phone portion intentional, broad operational read confirmed | Public base-table SELECT includes every field | Stage A 17-key public RPC; Stage B Admin-only whole-row read and anonymous SELECT revocation | Policy/rollback tests plus pause/payment/update regressions pass | Public until coordinated native release and Stage B | Same coordinated release sequence; no configuration value changes | User web+Android/iOS yes / current Worker no |
| 03 | Anyone can read every record in `academy_quiz_questions` | Error | Confirmed future answer-disclosure vulnerability; table empty | Public SELECT plus broad grants exposes `correct_option` | **Staged in `001`:** safe delivery/server submission and Admin/service-only answer reads | PGlite direct-query/RPC role tests passed | Production still exposed but has no questions | Apply `001`; use RPCs before adding content | No/No for DB fix |
| 26 | Signed-in users can read `surge_pricing_rules` | Warning | Confirmed configuration read; exploit not established | Authenticated-only unrestricted SELECT | Confirm server-only pricing need; otherwise Admin/server only | Policy/source review | Pricing internals visible to signed-in users | Separate targeted policy change | No/No expected |
| 27 | Signed-in users can read training video settings | Warning | Playback intentional; `updated_by` exposure unnecessary | One policy returns every column | Proposed playback-only projection; retain Admin editor identity | Live policy and Admin RPC reviewed | Low-severity editor identity exposure | Narrow read contract without changing video rules | No/No if fields preserved |
| 28 | Anyone can read `app_bundles` | Warning | Release metadata may be intentional | PUBLIC policy also covers non-release rows | Restrict to released channels if internal artifacts exist | Policy reviewed | Unreleased artifact metadata may be exposed | Coordinate updater-compatible policy | No/No if contract preserved |
| 29 | Anyone can add `contact_leads` | Warning | Intentional public INSERT; no public READ | Unrestricted submission fields | Allowlist/validate fields; preserve lead delivery | Policy reviewed; no row inserted | Spam/malformed-content risk only | Separate validation/policy change | No/No |
| 30 | Anyone can read `settings` | Warning | Partly intentional public operations content | Whole-row public read | Publish only required operating fields | No credentials identified in prior review | Internal future fields could leak | Coordinated config projection | Depends on clients / No |
| 31 | Signed-in users can read payout notification templates | Warning | Confirmed template read; no payout authority | Authenticated whole-table SELECT | Admin/server only if no client consumes them | Policy reviewed | Text template disclosure only | Separate policy change | No/No |
| 32 | Anyone can add `leads` | Warning | Intentional public INSERT; duplicate policies | Two permissive insert paths and unrestricted fields | Consolidate and validate writes; do not relax reads | Policy reviewed; no row inserted | Spam/malformed-content risk | Separate validation/policy change | No/No |
| 33 | Anyone can add `callback_requests` | Warning | Intentional public INSERT; Admin-only READ | Unrestricted submission fields | Allowlist/validate fields | Policy reviewed; no row inserted | Spam/malformed-content risk | Separate validation/policy change | No/No |
| 34 | Anyone can read `banners` | Warning | Intentional/false positive for approved public content | Published-content policy | No correction if all rows/fields are approved public | Classification review | Only future unintended fields | Optional documentation/assertion | No/No |
| 35 | Signed-in users can read `start_otp_config` | Warning | Configuration read, not OTP disclosure | Authenticated whole-row SELECT | Expose only required fields; preserve server enforcement | No OTP values in table; OTP logic not retested | Timing/attempt internals visible | Separate OTP-approved change only | No/No if contract preserved |
| 36 | Anyone can read every FAQ | Warning | **Confirmed inactive-content exposure** | Unrestricted policy ORs with active-only policy | **Staged in `001`:** remove unrestricted policy | Public active-only and Admin draft tests passed | Production drafts still readable | Apply `001` | No/No |
| 37 | Anyone can add `faq_feedback` | Warning | Intentional public INSERT; no public SELECT finding | Unrestricted submission fields | Allowlist/validate submissions | Policy reviewed; no row inserted | Spam/malformed-content risk | Separate validation/policy change | No/No |
| 38 | Leaked-password protection is off | Info | Conditional configuration risk | Auth setting disabled | Enable only if User/Admin password flows exist; phone OTP unaffected | Configuration finding reviewed | Existing passwords not retroactively checked | Owner dashboard setting | No/No |
| 39 | Anyone can read `app_update_configs` | Info | Release metadata generally intentional | Public whole-table read | Expose released app/platform rows only | Policy and Worker update RPC reviewed | Internal/test release rows could leak | Coordinate updater-compatible policy | No/No if contract preserved |
| 40 | Anyone can read `events_ingestion` | Info | **Confirmed operational metadata exposure** | Public SELECT policy and broad grants | **Staged in `001`:** Admin/service-only reads | All six role classes tested in PGlite | Production metadata still public | Apply `001` | No/No |
| 41 | Signed-in users can read `dispatch_config` | Info | Confirmed dispatch-internals read | Authenticated whole-table SELECT | Remove client read; keep server/Admin | Policy reviewed; no dispatch invoked | Timing/batch/cooldown internals visible | Separate policy change | No/No |
| 42 | Anyone can read `testimonials` | Info | Intentional/false positive for approved public content | Published-content policy | No correction if all content is approved public | Classification review | Only future unintended fields | None | No/No |

### Storage — 9 rows, 4 groups

| # | Finding name | Severity | Classification | Root cause | Correction implemented or proposed | Test result | Remaining risk | Production requirement | New User/Worker AAB? |
|---|---|---|---|---|---|---|---|---|---|
| 43 | Anyone can list files in `app-pdfs` | Info | Public document/listing exposure; duplicate group A | Public bucket plus overlapping list policy | Choose audience and consolidate to one action/bucket policy | Metadata-only review | Listing remains public | Coordinated storage policy change | No/No |
| 44 | Anyone can list files in `worker-photos` | Info | Public profile photos may be intentional | Public bucket and enumeration | Separate public profile images from verification material; decide listing separately | Metadata-only review; no objects read | Enumeration remains public | Separate storage design if private material exists | Worker yes only if reader changes / User depends |
| 45 | Anyone can list files in `ota-bundles` | Info | Release artifact exposure; no objects found previously | Public bucket/list policy | Public released artifacts only; private internal channels | Metadata-only review | Future internal artifacts could be listed | Updater-compatible policy change | No/No if release contract preserved |
| 46 | Anyone can list files in `app-pdfs` — second rule | Info | **Duplicate of group A** | Overlapping policy | Consolidate with #43/#49/#50/#51 | Same group review | Same | Same coordinated change | No/No |
| 47 | Signed-in users can list `legal-pdfs` | Info | Duplicate group B; public policy is broader | Authenticated rule overlaps public rule | Consolidate with #49 | Same group review | Public rule dominates | Same coordinated change | No/No |
| 48 | Anyone can list files in `worker-upi-qr` | Info | **Confirmed unnecessary public QR access** | Public bucket and bucket-wide SELECT override owner rule | **Staged in `002`:** private bucket, owner/Admin/service reads, objects preserved | Five-object synthetic role test and rollback passed | Five production images remain public until approved coordinated change | Complete signed-image handoff, then apply `002` | User yes if readers change / Worker no |
| 49 | Anyone can list files in `app-pdfs` and `legal-pdfs` | Info | **Duplicate groups A+B; broadest rule** | One public policy covers both buckets | Remove duplicates together after audience decision | Same group review | Same | Same coordinated change | No/No |
| 50 | Anyone can list files in `app-pdfs` — third rule | Info | **Duplicate of group A** | Overlapping policy | Consolidate with #43 | Same group review | Same | Same coordinated change | No/No |
| 51 | Anyone can list files in `app-pdfs` — fourth rule | Info | **Duplicate of group A** | Overlapping policy | Consolidate with #43 | Same group review | Same | Same coordinated change | No/No |

## Additional non-scan item: `academy_lesson_targets`

The table remains empty and absent from the 51-row scan. Its unrestricted PUBLIC SELECT would expose future target assignments. Proposed correction: a session-derived eligible-lessons response, with no individual `target_value` exposure. This was investigated but not added to the approved Phase 1 migration. No current content requires an emergency change or AAB.

## Final regression evidence

- Phase 1 Admin Edge: **7 passed, 0 failed**; deployed entrypoint `deno check` passed.
- Phase 1 synthetic PostgreSQL/storage: **14 passed, 0 failed**, including rollbacks.
- Existing unrelated Edge safety spot-check: **6 passed, 0 failed**.
- User App disposable pricing/wallet/UI suites: **106 passed, 0 failed**, including the formerly excluded UI test.
- Full Worker sequential regression: **162 files / 1,608 tests passed, 0 failed**, with no environment timeouts. Automatic preview builds reported `build OK` throughout the change.

## Required owner actions

1. Approve deployment of only `admin-token-health` when ready; verify anonymous 401, worker/customer 403 and Admin 200 in staging before production.
2. Approve `001_quiz_events_faq.sql` separately; then run `003_verification.sql` and synthetic Admin/Academy checks.
3. Do not run `002_worker_upi_qr_private.sql` until the QR handoff is implemented or upload is disabled. Approve that storage change separately.
4. Keep all further-investigation items, remaining 51 findings and OTP/payment/payout work outside this Phase 1 deployment unless separately approved.
