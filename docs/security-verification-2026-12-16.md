# Focused security verification — 16 December 2026

## Scope and safety

Read-only verification covered the fresh production scan, live catalog/policies/grants/function definitions, safely callable deployed Edge endpoints, the Worker source at `ddee9b66`, User App snapshot `a02a0a6f`, and Admin Panel snapshot `cfb9555d`.

No migration, RPC mutation, production write, real payment, wallet debit, push, beneficiary registration, deployment, publication, RLS change, availability change, booking-dispatch change, payout change, finding dismissal, or mark-as-fixed action was performed. No private files were listed or downloaded. No valid worker/customer session was available for cross-user authorization tests.

The fresh scan at 05:17 UTC returned **51 active findings**, not 36: **3 error, 34 warning, 14 info**. All 51 were assessed. `academy_lesson_targets`, requested separately, was also checked although it is absent from the fresh scan. Nine storage rows consolidate into four bucket-level issues; therefore the scan represents **46 technical groups**, plus the manually checked lesson-target group.

## Executive result

### Confirmed issues requiring owner approval before correction

1. **Deployed `admin-token-health` has no authentication.** A safe anonymous `GET` with `limit=0` returned HTTP 200 and operational repair metrics, with zero worker rows requested or returned. Current source shows that ordinary requests can return worker names, phone numbers, health fields, and partially masked tokens. The personal-data response was deliberately not exercised.
2. **`worker-upi-qr` is publicly readable.** The bucket is public, a bucket-wide public SELECT policy overrides the owner-folder policy, and five historical objects exist. This is a genuine unnecessary exposure of legacy payout-related QR images. No object name or content was read.
3. **Quiz policy would disclose future correct answers.** `academy_quiz_questions.correct_option` is readable through unrestricted PUBLIC SELECT policies and broad table grants. The table currently has zero questions, so there is no present answer leakage. Authenticated-only access would not fix the design; learners must never receive the answer column before submission.
4. **FAQ publication filtering is defeated by an overlapping policy.** `faqs_public_read` requires `is_active=true`, but `public_read_faqs` allows every row. Permissive policies combine with OR, so inactive FAQs are publicly readable.
5. **Operational ingestion metadata is publicly readable.** `events_ingestion` permits anonymous and authenticated SELECT and contains source, counts, errors, and free-text notes. One row exists; its contents were not inspected, so sensitivity of that row is unconfirmed.
6. **Current Worker Edge source contains additional authorization gaps.** `report-missed-booking` has no caller verification before a service-role diagnostic insert; its deployed empty-request check reached the same validation response without authentication. `get-worker-leaderboard` decodes JWT claims without verifying the signature and falls back to an arbitrary active worker when identity is unresolved. `dispatch-pending-bookings` has no caller check in source. Mutating or data-returning exploit requests were not made, so their deployed impact remains source-only.

### Important result for wallet pricing

**The current User App server source does independently calculate and validate prices.** The database's paid-booking trigger alone is not an independent price calculator, but direct clients cannot call the wallet/mixed booking RPCs. No public underpayment exploit was demonstrated.

- Maid pricing is recomputed from the authenticated profile's managed flat, active Admin task/workload prices, community overrides, loyalty tier, and exact IST slot adjustment.
- Bathroom pricing is recomputed from saved community/global unit and glass prices, bathroom count 1–4, glass selection, loyalty, and slot adjustment. There is no silent hardcoded-price fallback in the current User App source.
- Wallet-only payment uses the full validated total, ignoring a manipulated wallet contribution. Mixed payment uses exact integer paise and a server-saved intent; callback owner, order, request, payment mode, wallet split, provider amount/status/currency, and replay are checked.
- Deployed `create-razorpay-order` rejects missing and invalid tokens with 401. Deployed `create-paid-booking` rejects missing tokens with 401 and invalid tokens with a 500 `Invalid or expired token` response; rejection is verified, although the latter status is an error-handling defect rather than an authorization bypass.
- **Remaining defense-in-depth gap:** the live paid service-role trigger checks `base + loyalty + surcharge = total` but trusts the supplied base. A disposable PGlite fixture loaded with the live trigger definition accepted synthetic paid ₹1 Maid and Bathroom quotes without pricing-table recalculation. This is not publicly reachable through the checked RPC grants and does not negate the User App Edge validation. Keep the Edge validation; add authoritative DB quote verification only as a separately approved, coordinated hardening change.

## Priority findings and targeted designs

### 1. Wallet booking, discounts, Bathroom, and mixed payments

**Live protections verified**

- `create_wallet_booking(uuid,numeric,jsonb)`, `create_booking_from_checkout_atomic(uuid,text)`, `debit_wallet_for_booking(uuid,integer)`, and `credit_wallet_on_cancel(uuid,text,boolean)` all deny EXECUTE to `anon` and `authenticated`; only trusted server paths can execute them.
- `create_wallet_booking` requires the service role, a stable request ID, an integer positive amount, and exact replay payload matching; it locks the wallet and checks sufficient funds.
- Mixed checkout consumes a server-saved `pending_bookings` intent under an advisory transaction lock, binds its owner/request/order, debits only its saved wallet portion, and inserts the booking and ledger atomically.
- Current cancellation credit delegates to the privileged ledger-based `_refund_cancelled_booking`; it does not simply refund the mutable booking price.
- Current User App `create-razorpay-order` validates the quote before creating a provider order. `create-paid-booking` derives identity from verified Firebase authentication and the linked profile, not a caller-supplied customer ID.
- Current User App tests prove negative slot discounts, loyalty tiers, exact mixed splits, manipulated ₹1 wallet contribution rejection, insufficient-funds rejection, cross-customer rejection, and duplicate-request/provider-evidence protections.

**Limits**

- Deployed source attestation is unavailable. HTTP rejection confirms endpoint behavior only; the independent pricing logic is verified in User App source snapshot `a02a0a6f`.
- The live DB paid trigger is a consistency check, not an independent quote authority. The older `create_wallet_booking` also accepts its amount from the trusted caller and does not supply the newer paid quote components expected by the trigger; do not reactivate or route new clients through it.
- No real transaction, provider capture, wallet mutation, or production fixture was used.

**Targeted fix**

Keep the current server Edge quote and saved-intent contract. In a separate User App + Admin/database change, introduce one authoritative server quote function that returns a versioned component breakdown and require every paid insertion to match it. Treat old committed checkout snapshots as immutable and test them explicitly. Do not change payout or commission code.

### 2. `flats`: required onboarding columns

Live columns are `id`, `building_id`, `community_id`, `flat_no`, `display_name`, `flat_size`, `tower`, `floor`, `door`, `created_at`, and `updated_at`. There are 6,768 rows; no resident name, occupant phone, or booking column exists in this table. Thus the scanner's unrestricted-read evidence is real, but a resident-PII leak is not established.

Current User App usage confirms:

- Flat selection needs `id`, `building_id`, `community_id`, `flat_no`, and `display_name`, scoped by selected community/building.
- The signed-in customer's managed flat-size read needs `flat_size` by the profile's `flat_id`.
- `tower`, `floor`, and `door` are currently unused and contain no values; timestamps are unnecessary for onboarding.
- Worker source has no direct flats-table read; server booking pricing reads the managed flat size.

**Targeted fix**

Provide a read-only flat-catalogue RPC/projection scoped by community/building returning only the five selection columns. Provide a session-derived own-flat endpoint for flat size. Update the User App hooks before revoking anonymous base-table access, preserving signed-out onboarding. Remove one of the duplicate public-read policies only as part of the coordinated change; removing just one leaves access unchanged.

### 3. `app_config`: public versus private fields

The specific phone-number warning is partly a false positive: `support_phone` and `worker_support_phone` are deliberately published support contacts. The broader table exposure is nevertheless unnecessary.

**Public client-facing fields**

- User/Worker update titles, messages, release notes, store URLs, minimum/latest version metadata, and update-enable flags required by supported clients.
- Published support phone numbers.
- `enable_pay_after_service`, `disable_online_payments`, `bookings_paused`, `bookings_paused_message`, and `scheduled_bookings_paused` where the User UI needs them. Server enforcement must remain authoritative.
- `enable_bank_payout_details` only if a supported Worker build still requires it.

**Private operational fields**

- `bypass_worker_freshness_gate`.
- Internal/future rollout, dispatch, diagnostic, and administrative controls not explicitly required by a client.
- Row ID and audit metadata are not required by the current User UI.

Current Worker update reads use `get_app_update_decision`, not direct `app_config` reads. Current User App `usePayAfterServiceEnabled` uses `select=*`; narrow that first. Server pause/payment functions may continue reading privately with the service role.

**Targeted fix**

Keep the existing update-decision RPC. Add an allowlisted public bootstrap/configuration response, migrate User and supported Worker consumers, then revoke PUBLIC base-table SELECT. Do not let concealment of a flag become its enforcement mechanism.

### 4. Academy answers and lesson targets

`academy_quiz_questions` and `academy_lesson_targets` are both empty. Both have unrestricted PUBLIC SELECT policies; Admin management policies use `is_admin()`. Broad table INSERT grants exist, but no public INSERT policy permits the write, so SELECT exposure—not public insertion—is the confirmed issue.

**Secure quiz design**

1. Authenticated lesson-delivery RPC derives the worker from the verified session and checks eligibility.
2. Return question ID, text, option content, images, and order; never return `correct_option` before submission. Delay answer-revealing explanations until after submission.
3. Submission RPC accepts question IDs and selected options only. It derives the worker, validates lesson membership/attempt rules, calculates the score server-side, and stores the result atomically.
4. Never accept a client score, pass flag, worker ID, or completion authority.
5. Revoke learner base-table SELECT or use explicit safe-column grants plus a private answer table. Check views and RPCs for alternate answer leakage.

For lesson targets, use a session-derived eligible-lessons response. Public target categories may be acceptable, but `target_value` should not expose individual worker IDs or restricted assignments. There is no current content requiring an emergency migration.

### 5. Training video settings

`worker_training_video_settings` is intentionally readable by signed-in Workers for `enabled` and `youtube_video_id`; that part is expected published-content behavior. The row is currently disabled and has no video. The same policy also exposes `updated_by`, an unnecessary Admin identity reference.

The live `admin_set_worker_training_video(boolean,text)` requires an authenticated Admin, validates the YouTube ID, prevents enabling without a video, pins `search_path`, and records `updated_by`. Anonymous EXECUTE is denied; authenticated EXECUTE is allowed subject to the function's Admin check. No direct table write policy exists.

**Targeted fix:** expose only playback fields to Workers and retain editor identity for Admin/server reads. This is low severity, not a secret-video or public-write vulnerability.

### 6. Push-health repair and heartbeat

Live `repair_worker_push_health(uuid,text)` has no internal ownership predicate and unconditionally replaces the target token and resets health/failure fields. However, live EXECUTE is denied to anonymous and authenticated roles and allowed to the service role. Direct public RPC exploitation is therefore blocked.

The current prepared heartbeat calls `authorizeWorkerOwner` before every service-role effect: it verifies the bearer with `auth.getUser`, resolves `workers.user_id`, requires the requested worker ID to match, and excludes deleted workers. Deployed malformed heartbeat requests return 400 `invalid_request`, consistent with the newer schema-validation handler. This does **not** prove deployed cross-user ownership enforcement.

**Targeted fix**

- Preserve service-only RPC grants.
- Verify deployed ownership with two synthetic worker accounts in staging: worker A's valid session must not repair worker B; A's own repair may proceed; unchanged tokens should not erase genuine failure evidence.
- Review alternate writers, especially `update_worker_fcm_token`, and add token-level serialization/uniqueness only after duplicate analysis.
- Check RPC errors before logging a successful repair. Avoid logging full worker identifiers or tokens.

## Fresh scan consolidation: all 51 rows

### Database configuration: 22 rows

| Rows | Assessment | Targeted action |
|---|---|---|
| `admin_set_payout_programme` dynamic SQL | **Guarded; not confirmed SQL injection.** Live body checks Admin, allowlists setting names, uses `%I`, server-selected casts, parameterized values, reason, and audit. Authenticated execution is intentional for Admin. | Preserve payout behavior. No emergency fix; optional static SQL refactor only with separate payout approval. |
| 21 mutable-search-path functions | **Confirmed hardening warnings, not 21 demonstrated exploits.** All 21 deny anonymous/authenticated EXECUTE; anonymous/authenticated CREATE on `public` is also denied. Three are trigger functions (`trigger_booking_assignment`, `notify_pushcut_new_booking`, `update_support_thread_on_message`) and deserve priority because triggers run through table activity. | Pin `search_path=pg_catalog,public` and schema-qualify dependencies per exact overload. Test trigger, token, notification, and legacy booking callers. Authorization must be reviewed separately. |

The 18 non-trigger search-path subjects are `check_expired_assignments`, `create_admin_email_user`, `get_app_setting`, `get_available_workers_by_rating`, `get_booking_assignment_status`, `get_booking_status`, `handle_expert_booking_response`, `handle_expired_assignments`, `handle_worker_response`, `run_scheduled_prealerts`, `send_real_fcm_notification`, `simple_assign_to_next_worker`, `test_booking_assignment_system`, `test_complete_booking_system`, `test_fcm_notification`, `update_expert_availability`, `update_worker_fcm_token`, and `worker_respond_to_booking`.

### Table RLS exposure: 19 rows

| Table | Classification | Required direction |
|---|---|---|
| `flats` | Broad catalogue read confirmed; resident PII not established; onboarding dependency confirmed. | Scoped minimal projection; coordinated User change. |
| `app_config` | Support-phone claim partly false positive; broad operational-field exposure confirmed. | Allowlisted public config; private operational controls. |
| `academy_quiz_questions` | Future answer-disclosure vulnerability; currently empty. | Safe question/submission RPCs before adding content. |
| `worker_training_video_settings` | Playback read intentional; editor identity unnecessary. | Narrow playback projection. |
| `surge_pricing_rules` | Signed-in pricing configuration read, not direct modification. | Confirm client need; otherwise Admin/server only. |
| `app_update_configs` | Public release metadata is generally intentional. | Expose released app/platform rows only; keep internal/test metadata private. |
| `events_ingestion` | Unnecessary public operational telemetry read confirmed. | Admin/service only or sanitized aggregate. |
| `app_bundles` | Release URLs/hash/size may be intentionally public; policy is PUBLIC despite its authenticated-style name. | Restrict to released channels; preserve updater compatibility. |
| `contact_leads` | Public INSERT, not public READ; Admin-only read confirmed. | Keep only if required; validate/allowlist writable fields and abuse controls. |
| `settings` | Public operating hours/features/cancellation timing; no credentials identified. | Publish only fields clients require. |
| `payout_notification_templates` | Signed-in title/body templates; no payout authority. | Admin/server only unless a client consumes them. |
| `leads` | Public INSERT with duplicate permissive insert policies; reads are Admin-only. | Consolidate and validate writes; no read relaxation. |
| `dispatch_config` | Signed-in read exposes dispatch timing/batch/cooldown internals. | Remove client read; keep server/Admin access. |
| `callback_requests` | Public INSERT, Admin-only SELECT. | Validate/allowlist submission fields. |
| `banners` | Intended published content. | False positive if all rows/fields are approved public content. |
| `testimonials` | Intended published content. | False positive if all rows/fields are approved public content. |
| `start_otp_config` | Signed-in configuration includes enable/attempt/spacing/TTL settings, not OTP values. | Low severity; keep server enforcement and expose only required fields. |
| `faqs` | **Inactive-content exposure confirmed** through overlapping unrestricted policy. | Remove unrestricted read; retain `is_active=true`. |
| `faq_feedback` | Public INSERT only; no public SELECT finding. | Validate/allowlist submissions. |

### Storage exposure: 9 rows → 4 groups

| Group | Consolidation and assessment | Required direction |
|---|---|---|
| `app-pdfs` + `legal-pdfs` | Six overlapping findings/policies, not six independent breaches. Both buckets are public; `public_read_legal_pdfs` covers both, making the narrower authenticated legal rule ineffective. Two app-pdf objects exist. | Choose intended public document audience, consolidate to one policy per action/bucket, and remove duplicates together. |
| `ota-bundles` | Public listing/read policy; bucket public. No objects were returned by the count query. | Public only for released artifacts; internal channels private; preserve hashes/signatures. |
| `worker-photos` | Public enumeration/read and public bucket; 26 objects. Public profile photos may be intentional. | Separate public profile images from verification material; decide listing separately from URL delivery. |
| `worker-upi-qr` | **Confirmed unnecessary public access** overriding owner-folder SELECT; five legacy objects. | Make private, remove public SELECT, preserve owner/Admin access, verify old historical references before changing URLs. |

### Auth configuration: 1 row

Leaked-password protection is off. This matters only where password sign-up/change is used; it does not strengthen phone-OTP-only login. Enable it in the Supabase Auth dashboard if any User/Admin password flow exists. Existing passwords are not retroactively checked.

## Deployed Edge evidence versus source-only evidence

| Endpoint | Safe deployed check | Verified conclusion | Remaining limit |
|---|---|---|---|
| `admin-token-health` | Anonymous `GET limit=0` → 200, zero workers, aggregate metrics | **Deployed missing-auth defect confirmed** | Personal-data response not requested; source shows exposed fields |
| `create-razorpay-order` | Missing/invalid token → 401 | Deployed token rejection verified | Valid-user pricing test not run; no order created |
| `create-paid-booking` | Missing token → 401; invalid token → 500 rejection | Deployed token rejection verified | Invalid-token status should be 401; no booking/payment attempted |
| `booking-notifications` | Missing/invalid token → 401 | Deployed token rejection verified | Current Worker source checks only header presence; valid non-service authorization unverified |
| `send-fcm` | Missing/invalid token → 401 | Deployed token rejection verified | Same valid non-service authorization limit; no push sent |
| `worker-heartbeat` | Empty/malformed request → 400 `invalid_request` | Deployed schema validation consistent with prepared source | Cross-user ownership not verified without synthetic sessions |
| `report-missed-booking` | Anonymous empty request → 400 required-field validation | Deployed unauthenticated reachability confirmed | Current source then inserts without auth; no write test performed |
| `get-worker-leaderboard` | Malformed token → 401 | Malformed-token rejection verified | Forged valid-looking claims/fallback not tested because response could expose worker data |
| `create-pending-booking` | Request → 404 function not found | Not deployed on this backend | Do not assume its source protects production |

`dispatch-pending-bookings` was not invoked because current source performs production timeout/dispatch mutations immediately. Its missing caller check remains source-only. Admin OTP functions and completed OTP audits were intentionally excluded.

## Isolated verification results

- **User App focused suite:** six files, **193 passed, 0 failed**, 388 assertions. Covered Maid/Bathroom saved prices, community overrides, glass, count limits, loyalty tiers, positive/negative slot adjustments, committed quotes, wallet-only and mixed splits, ownership, replay, provider evidence, and tamper rejection.
- An initial run additionally included `maid-quote-refresh.test.ts`; it could not start because `@tanstack/react-query` is absent in the read-only snapshot. The final six-file run excluded that UI-only test. No application assertion failure occurred.
- **Disposable PGlite live-trigger fixture:** two synthetic paid inserts (Maid and Bathroom) with internally consistent ₹1 quote components were accepted without pricing-table recalculation. This proves the DB trust-boundary gap only; it does not prove public exploitability.
- **Live metadata:** function fingerprints recorded for wallet/mixed/debit/refund, pricing trigger, push repair, and training administration. Policies, effective role privileges, trigger enablement, bucket visibility, object counts, and row counts were read without changing them.
- No production test records or simulated payment intents were created.

## Cross-app impact and required production changes

| Change | User App | Worker App | Admin Panel | Production action required |
|---|---|---|---|---|
| Token-health authorization | None | No booking/heartbeat contract change | Admin session must be authorized | Patch source, test anonymous/worker/Admin cases, deploy only after approval |
| Private legacy QR bucket | None | Historical QR display may need signed URLs | Admin review needs authorized read | Bucket/policy migration after reference check and approval |
| Quiz answer boundary | None | Future Academy client must use question/submission contracts | Admin authoring remains Admin-only | Coordinate RPC/schema/policy change before adding questions |
| Flat catalogue projection | Update selection and own-flat-size hooks first | No direct change expected | Admin management remains unchanged | Coordinated RPC/policy release; preserve signed-out onboarding |
| Public config projection | Replace `select=*` with allowlisted bootstrap | Preserve update RPC and supported old-build flags | Admin writes remain private | Coordinated config/RPC/RLS release |
| Training playback projection | None | Continue receiving enabled/video ID | Keep updated_by/editor details | Narrow read contract; low priority |
| FAQ/events/dispatch/settings cleanup | Verify public content/bootstrap needs | Verify Worker config needs | Admin/server retain full access | Targeted policy/RPC migrations after approval |
| Search-path pinning | Regression-test booking/payment callers | Regression-test triggers/token/heartbeat | Deploy shared DB change deliberately | One reviewed migration per exact overload; no logic changes |
| DB authoritative paid quote | Coordinate with current Edge quote/saved intents | No payout formula change | Admin pricing remains source of truth | Separate defense-in-depth project; not an emergency payout patch |
| Auth leaked-password setting | Only if password auth is used | Phone OTP unaffected | Only if password auth is used | Supabase dashboard setting by owner |

## Release recommendation

**Do not treat the current scan as clean.** Prioritize the deployed token-health authentication fix and private legacy QR storage, then close FAQ/events exposure and implement the quiz contract before adding questions. Coordinate flat/config changes with the User App to avoid onboarding or payment-option regressions. Wallet pricing has substantial current server protections and passing isolated tests; do not rewrite payment, payout, commission, booking, availability, or dispatch logic under this security task.

Every production fix and deployment listed above awaits separate owner approval.
