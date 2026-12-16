# Consolidated security tracker — 16 December 2026

Latest fresh production scan: **47 active findings — 2 errors, 32 warnings, 13 informational**, reduced from 48. The only newly absent scanner row is the signed-in payout-template read. No new scanner finding appeared. `academy_lesson_targets` was already absent from the scanner; its restriction was independently verified in production rather than inferred from scanner omission.

Classification uses the requested categories. Intentional public behavior and duplicate scanner rows are tracked separately from false positives. A duplicate does not resolve its underlying exposure; intentional access does not establish that validation or abuse controls are sufficient.

## Original 51 findings

| Ref | Finding | Severity | Current classification | Evidence / remaining action |
| --- | --- | --- | --- | --- |
| 01 | Anyone can read every record in `flats` | Error | **Pending deployment** | Two PUBLIC reads expose 6,768 rows. Two-stage `007`/`007B` and Firebase-verified own-size handoff are isolated-tested; await User App/native release, Admin coordination and approval. |
| 02 | Anyone can see phone numbers in `app_config` | Error | **Pending deployment** | Whole-row public read exposes operational fields; support-phone portion is intentional. Two-stage `008`/`008B` and 17-field reader handoff are isolated-tested; await User App/native release and approval. |
| 03 | Anyone can read `academy_quiz_questions` | Error | **Resolved and production-verified** | Learner answer policy removed; safe delivery/server-scoring functions and Admin/service permissions verified. |
| 04 | Caller input shapes `admin_set_payout_programme` commands | Warning | **Requires further investigation** | Admin check, allowlist, identifier quoting and typed casts found; no injection demonstrated. No payout change proposed under this task. |
| 05 | Mutable search path — `trigger_booking_assignment()` | Warning | **Requires further investigation** | Theoretical definer hijack; public schema CREATE is unavailable to public roles. Verify body/grants/name resolution before targeted hardening. |
| 06 | Mutable search path — `update_worker_fcm_token` | Warning | **Requires further investigation** | Same class; token-writer regression required before any change. |
| 07 | Mutable search path — `notify_pushcut_new_booking()` | Warning | **Requires further investigation** | Scanner identifies the overload; verify deployed body/grants and name-resolution prerequisites. |
| 08 | Mutable search path — `handle_expired_assignments()` | Warning | **Requires further investigation** | Same class; no expiry change made. |
| 09 | Mutable search path — `simple_assign_to_next_worker(uuid)` | Warning | **Requires further investigation** | Same class; no dispatch change made. |
| 10 | Mutable search path — `create_admin_email_user` | Warning | **Requires further investigation** | Same class; Admin account-creation tests required. |
| 11 | Mutable search path — `test_complete_booking_system(text,text,text)` | Warning | **Requires further investigation** | Same class; test-only routine requires separate review. |
| 12 | Mutable search path — `send_real_fcm_notification(uuid,text,text,jsonb)` | Warning | **Requires further investigation** | Same class; notification behavior untouched. |
| 13 | Mutable search path — `get_booking_status` | Warning | **Requires further investigation** | Same class; no booking reader change made. |
| 14 | Mutable search path — `get_app_setting` | Warning | **Requires further investigation** | Same class; no configuration reader change made. |
| 15 | Mutable search path — `run_scheduled_prealerts` | Warning | **Requires further investigation** | Same class; scheduled alerts untouched. |
| 16 | Mutable search path — `handle_worker_response` | Warning | **Requires further investigation** | Same class; offer responses untouched. |
| 17 | Mutable search path — `update_expert_availability(uuid,text,bool)` | Warning | **Requires further investigation** | Same class; availability untouched. |
| 18 | Mutable search path — `handle_expert_booking_response(uuid,text,uuid)` | Warning | **Requires further investigation** | Same class; offer responses untouched. |
| 19 | Mutable search path — `get_booking_assignment_status(uuid)` | Warning | **Requires further investigation** | Same class; booking reads untouched. |
| 20 | Mutable search path — `worker_respond_to_booking` | Warning | **Requires further investigation** | Same class; offer responses untouched. |
| 21 | Mutable search path — `check_expired_assignments` | Warning | **Requires further investigation** | Same class; expiry/dispatch untouched. |
| 22 | Mutable search path — `update_support_thread_on_message()` | Warning | **Requires further investigation** | Same class; support triggers untouched. |
| 23 | Mutable search path — `test_booking_assignment_system(text,text,text)` | Warning | **Requires further investigation** | Same class; test-only routine requires separate review. |
| 24 | Mutable search path — `test_fcm_notification` | Warning | **Requires further investigation** | Same class; no push test performed. |
| 25 | Mutable search path — `get_available_workers_by_rating(text,text)` | Warning | **Requires further investigation** | Same class; worker selection untouched. |
| 26 | Signed-in users can read `surge_pricing_rules` | Warning | **Confirmed configuration/metadata exposure** | Pricing configuration disclosure confirmed; no manipulation demonstrated. Necessity of client access requires separate pricing-approved correction. |
| 27 | Signed-in users can read training-video settings | Warning | **Confirmed configuration/metadata exposure** | Playback is intentional, but `updated_by` exposure is unnecessary. Playback-only projection proposed; unchanged. |
| 28 | Anyone can read `app_bundles` | Warning | **Requires further investigation** | Release metadata may be intentional; unreleased/internal artifact audience needs confirmation. |
| 29 | Anyone can add `contact_leads` | Warning | **Intentional public behavior** | Public submission is intentional and no public READ was found. Input validation/spam controls remain separate hardening. |
| 30 | Anyone can read `settings` | Warning | **Requires further investigation** | Some operating content is public; field-level audience review is still required. |
| 31 | Signed-in users can read payout notification templates | Warning | **Resolved and production-verified** | Ordinary signed-in policy replaced by Admin-only read; all 57 rows/fingerprint and service-only rendering functions unchanged. |
| 32 | Anyone can add `leads` | Warning | **Intentional public behavior** | Intentional public lead submission; no public READ finding. Duplicate insert policies can be consolidated separately. |
| 33 | Anyone can add `callback_requests` | Warning | **Intentional public behavior** | Intentional public request submission with Admin-only reads; validation remains separate hardening. |
| 34 | Anyone can read `banners` | Warning | **Intentional public behavior** | Published marketing content is intentionally public; no private field was identified. |
| 35 | Signed-in users can read `start_otp_config` | Warning | **Confirmed configuration/metadata exposure** | Timing/attempt configuration is visible, not OTP values or an OTP bypass. Any correction requires separate OTP approval. |
| 36 | Anyone can read every FAQ | Warning | **Resolved and production-verified** | Anonymous active reads work; inactive rows are excluded; Admin draft lifecycle passed isolated tests. |
| 37 | Anyone can add `faq_feedback` | Warning | **Intentional public behavior** | Public feedback submission is intentional; no public SELECT finding. |
| 38 | Leaked-password protection is off | Info | **Informational only** | Password-account hardening; confirm password-based User/Admin flows. Phone OTP is unaffected. Same issue as the database lint finding. |
| 39 | Anyone can read `app_update_configs` | Info | **Informational only** | Released update metadata is generally intentional; internal/test channels still need audience discipline. |
| 40 | Anyone can read `events_ingestion` | Info | **Resolved and production-verified** | Public policy and direct grants removed; Admin/service-only access verified. |
| 41 | Signed-in users can read `dispatch_config` | Info | **Confirmed configuration/metadata exposure** | Dispatch timing/batch/cooldown internals are exposed; no dispatch mutation demonstrated or change made. |
| 42 | Anyone can read `testimonials` | Info | **Intentional public behavior** | Published testimonial content is intentionally public. |
| 43 | Public file listing in `app-pdfs` | Info | **Requires further investigation** | Public document audience/listing requirement needs confirmation; duplicate group A. |
| 44 | Public file listing in `worker-photos` | Info | **Requires further investigation** | Public profile images may be intentional; verification material must be separated before any listing decision. |
| 45 | Public file listing in `ota-bundles` | Info | **Informational only** | Released artifacts can be public; internal channels must not inherit the same audience. |
| 46 | Second `app-pdfs` listing rule | Info | **Duplicate — underlying issue remains open** | Duplicate of #43; underlying audience decision remains open. |
| 47 | Signed-in `legal-pdfs` listing rule | Info | **Duplicate — underlying issue remains open** | Narrower rule covered by broader #49; not an independent exposure. |
| 48 | Public file listing in `worker-upi-qr` | Info | **Confirmed public legacy QR access — compatibility-constrained** | Five legacy objects and public access retained intentionally pending coordinated signed-image compatibility. |
| 49 | Public `app-pdfs` and `legal-pdfs` listing rule | Info | **Requires further investigation** | Broad shared rule for groups A+B; document audience must be confirmed before consolidation. |
| 50 | Third `app-pdfs` listing rule | Info | **Duplicate — underlying issue remains open** | Duplicate of #43. |
| 51 | Fourth `app-pdfs` listing rule | Info | **Duplicate — underlying issue remains open** | Duplicate of #43. |

## Additional and non-scanner findings

| Ref | Finding | Current classification | Evidence / remaining action |
| --- | --- | --- | --- |
| A01 | `academy_lesson_targets` PUBLIC targeting read | **Resolved and production-verified** | `005` deployed independently; anonymous API now returns 401, only Admin policy remains, service access preserved and table remains empty. |
| E01 | `admin-token-health` anonymous diagnostic access | **Resolved and production-verified** | Live anonymous GET returns 401 and unsupported POST 405; seven isolated role tests pass. Authorized production Admin session check remains a manual verification option. |
| E02 | `report-missed-booking` caller identity | **Requires further investigation** | Source lacks caller verification before diagnostic insert; deployed cross-user behavior not established. |
| E03 | `get-worker-leaderboard` identity/fallback | **Requires further investigation** | Malformed token rejected; source-only unverified claims and arbitrary fallback require synthetic identity tests. |
| E04 | `dispatch-pending-bookings` caller authorization | **Requires further investigation** | Source lacks caller check; function was not invoked because it can mutate dispatch. |
| E05 | `admin-upload-qr` Admin authorization | **Requires further investigation** | Invalid GET returned 405; POST authorization not invoked. QR storage remains unchanged. |
| E06 | Paid-booking trigger trusts supplied base quote | **Requires further investigation** | Service-only trust-boundary gap reproduced in PGlite; no public underpayment exploit demonstrated. No pricing/wallet change started. |
| E07 | `repair_worker_push_health` cross-user ownership | **Requires further investigation** | RPC is service-role-only and prepared heartbeat has ownership guard; deployed worker-A/worker-B case still needs synthetic staging sessions. |

## Remaining warning and informational risk groups

| Group | Count | Actual-risk interpretation |
| --- | ---: | --- |
| Warnings: confirmed configuration/metadata exposure | 3 | `surge_pricing_rules`, training-video `updated_by`, `start_otp_config`; no pricing manipulation or OTP bypass demonstrated. |
| Warnings: theoretical hardening | 21 | Mutable search paths; real missing configuration, not 21 demonstrated code-execution vulnerabilities. |
| Warnings: guarded dynamic SQL | 1 | `admin_set_payout_programme`; Admin check/allowlist/quoting/casts found, no injection demonstrated. |
| Warnings: owner/audience confirmation | 2 | `app_bundles`, `settings`. |
| Warnings: intentional public behavior | 5 | Four public submission surfaces plus public banners; abuse controls remain separate. |
| Info: confirmed exposure | 2 | `dispatch_config` and legacy public QR access; no dispatch/payment compromise demonstrated. |
| Info: audience confirmation | 3 | `app-pdfs`, `worker-photos`, shared `app-pdfs`/`legal-pdfs` rule. |
| Info: duplicates | 4 | Three repeated `app-pdfs` rows and narrower legal-PDF rule; underlying issues stay open. |
| Info: intentional public content/artifacts | 3 | Update metadata, testimonials, released OTA bundles; drafts/internal channels still require discipline. |
| Info: conditional Auth hardening | 1 | Leaked-password protection; phone OTP unaffected and lint duplicate counted once. |

## The 255 database security lint findings

Fresh read-only Supabase lint on 16 December 2026 reports **231 warnings + 24 informational = 255**, across nine types. These overlap the 47 scanner findings and are not 255 confirmed vulnerabilities.

| Lint type | Count | Assessment / required follow-up |
| --- | ---: | --- |
| RLS enabled with no policy | 24 | Usually default-deny for ordinary clients and often intentional service-only OTP/payout/internal tables. Verify privileged paths; never add permissive policies just to clear lint. |
| Mutable function search path | 56 | Broader inventory than the scanner's 21. Prioritize definer status, EXECUTE grants and writable name-resolution locations; no mass rewrite. |
| Extension in public | 2 | `http`, `pg_trgm`; schema-placement/privilege review, not proof of client exploit. Check dependencies before any relocation. |
| Materialized view in API | 1 | `community_hourly_availability` is API-accessible; confirm projected fields/audience. Base-table RLS does not automatically protect materialized results. |
| Anonymous EXECUTE on SECURITY DEFINER | 20 | Real grants, not service-only. Some public update/catalogue/telemetry functions are intentional; review operational bodies and guards individually. |
| Signed-in EXECUTE on SECURITY DEFINER | 149 | Many intentional Admin/owner-guarded RPCs. Verify guards for sensitive payout/refund/delete routines rather than revoking indiscriminately. |
| Auth OTP long expiry | 1 | Email-provider OTP expiry follow-up; not booking/start OTP. Confirm active email flows. |
| Leaked-password protection disabled | 1 | Same underlying issue as scanner #38; count once. |
| Postgres security patches available | 1 | Platform maintenance follow-up for `supabase-postgres-17.4.1.074`; schedule owner-approved upgrade assessment. |

The separate **622 performance advisories** are not security findings: 36 unindexed foreign keys, 161 Auth RLS initialization-plan advisories, 407 multiple-permissive-policy advisories and 18 duplicate indexes. Multiple permissive policies in that section do not themselves prove unauthorized access. No historical migration or broad cleanup was changed.

## Current release impact

The previously deployed Academy/template corrections require no app update. The staged two-stage `flats` and `app_config` corrections require the supplied **User App source/function changes and new Android/iOS releases** before Stage B. Current Worker source needs no AAB. Current Admin needs the two supplied compatibility readers instead of its conflicting staged privacy package. Oldest supported installed-app behavior remains a physical release gate. Legacy QR storage remains unchanged.
