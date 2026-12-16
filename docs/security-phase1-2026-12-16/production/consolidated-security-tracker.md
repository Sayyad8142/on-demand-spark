# Consolidated security tracker — 16 December 2026

Latest fresh production scan: **47 active findings — 2 errors, 32 warnings, 13 informational**, reduced from 48. The only newly absent scanner row is the signed-in payout-template read. No new scanner finding appeared. `academy_lesson_targets` was already absent from the scanner; its restriction was independently verified in production rather than inferred from scanner omission.

Classification uses the requested categories. “False positive” can include a duplicate scanner row; it does not imply that the underlying shared issue is resolved.

## Original 51 findings

| Ref | Finding | Severity | Current classification | Evidence / remaining action |
| --- | --- | --- | --- | --- |
| 01 | Anyone can read every record in `flats` | Error | **Confirmed vulnerability** | Two PUBLIC reads expose 6,768 rows. `007` proposes five-field catalogue and own-size RPCs; undeployed pending User App migration. |
| 02 | Anyone can see phone numbers in `app_config` | Error | **Confirmed vulnerability** | Whole-row public read exposes operational fields; support-phone portion is intentional. `008` proposes an allowlisted public RPC; undeployed pending User App migration. |
| 03 | Anyone can read `academy_quiz_questions` | Error | **Resolved and production-verified** | Learner answer policy removed; safe delivery/server-scoring functions and Admin/service permissions verified. |
| 04 | Caller input shapes `admin_set_payout_programme` commands | Warning | **Requires further investigation** | Admin check, allowlist, identifier quoting and typed casts found; no injection demonstrated. No payout change proposed under this task. |
| 05 | Mutable search path — `074cdd…` | Warning | **Requires further investigation** | Theoretical definer hijack; public schema CREATE not available to public roles. Pin exact overload separately. |
| 06 | Mutable search path — `update_worker_fcm_token` | Warning | **Requires further investigation** | Same class; token-writer regression required before any change. |
| 07 | Mutable search path — `20dc80…` | Warning | **Requires further investigation** | Same class; exact overload must be identified before pinning. |
| 08 | Mutable search path — `354fd7…` | Warning | **Requires further investigation** | Same class. |
| 09 | Mutable search path — `3f191b…` | Warning | **Requires further investigation** | Same class. |
| 10 | Mutable search path — `create_admin_email_user` | Warning | **Requires further investigation** | Same class; Admin account-creation tests required. |
| 11 | Mutable search path — `450641…` | Warning | **Requires further investigation** | Same class. |
| 12 | Mutable search path — `4e8d9b…` | Warning | **Requires further investigation** | Same class. |
| 13 | Mutable search path — `get_booking_status` | Warning | **Requires further investigation** | Same class; no booking reader change made. |
| 14 | Mutable search path — `get_app_setting` | Warning | **Requires further investigation** | Same class; no configuration reader change made. |
| 15 | Mutable search path — `run_scheduled_prealerts` | Warning | **Requires further investigation** | Same class; scheduled alerts untouched. |
| 16 | Mutable search path — `handle_worker_response` | Warning | **Requires further investigation** | Same class; offer responses untouched. |
| 17 | Mutable search path — `b1aaf8…` | Warning | **Requires further investigation** | Same class. |
| 18 | Mutable search path — `b4a2bf…` | Warning | **Requires further investigation** | Same class. |
| 19 | Mutable search path — `bd929f…` | Warning | **Requires further investigation** | Same class. |
| 20 | Mutable search path — `worker_respond_to_booking` | Warning | **Requires further investigation** | Same class; offer responses untouched. |
| 21 | Mutable search path — `check_expired_assignments` | Warning | **Requires further investigation** | Same class; expiry/dispatch untouched. |
| 22 | Mutable search path — `e0bbad…` | Warning | **Requires further investigation** | Same class. |
| 23 | Mutable search path — `ea500b…` | Warning | **Requires further investigation** | Same class. |
| 24 | Mutable search path — `test_fcm_notification` | Warning | **Requires further investigation** | Same class; no push test performed. |
| 25 | Mutable search path — `ff68d8…` | Warning | **Requires further investigation** | Same class. |
| 26 | Signed-in users can read `surge_pricing_rules` | Warning | **Confirmed vulnerability** | Configuration disclosure confirmed; necessity of client access still requires separate pricing-approved correction. |
| 27 | Signed-in users can read training-video settings | Warning | **Confirmed vulnerability** | Playback is intentional, but `updated_by` exposure is unnecessary. Playback-only projection proposed; unchanged. |
| 28 | Anyone can read `app_bundles` | Warning | **Requires further investigation** | Release metadata may be intentional; unreleased/internal artifact audience needs confirmation. |
| 29 | Anyone can add `contact_leads` | Warning | **False positive with evidence** | Public submission is intentional and no public READ was found. Input validation/spam controls remain separate hardening. |
| 30 | Anyone can read `settings` | Warning | **Requires further investigation** | Some operating content is public; field-level audience review is still required. |
| 31 | Signed-in users can read payout notification templates | Warning | **Resolved and production-verified** | Ordinary signed-in policy replaced by Admin-only read; all 57 rows/fingerprint and service-only rendering functions unchanged. |
| 32 | Anyone can add `leads` | Warning | **False positive with evidence** | Intentional public lead submission; no public READ finding. Duplicate insert policies can be consolidated separately. |
| 33 | Anyone can add `callback_requests` | Warning | **False positive with evidence** | Intentional public request submission with Admin-only reads; validation remains separate hardening. |
| 34 | Anyone can read `banners` | Warning | **False positive with evidence** | Published marketing content is intentionally public; no private field was identified. |
| 35 | Signed-in users can read `start_otp_config` | Warning | **Confirmed vulnerability** | Timing/attempt configuration is visible, not OTP values. Any correction requires separate OTP approval. |
| 36 | Anyone can read every FAQ | Warning | **Resolved and production-verified** | Anonymous active reads work; inactive rows are excluded; Admin draft lifecycle passed isolated tests. |
| 37 | Anyone can add `faq_feedback` | Warning | **False positive with evidence** | Public feedback submission is intentional; no public SELECT finding. |
| 38 | Leaked-password protection is off | Info | **Informational only** | Conditional Auth configuration; phone OTP is unaffected. |
| 39 | Anyone can read `app_update_configs` | Info | **Informational only** | Released update metadata is generally intentional; internal/test channels still need audience discipline. |
| 40 | Anyone can read `events_ingestion` | Info | **Resolved and production-verified** | Public policy and direct grants removed; Admin/service-only access verified. |
| 41 | Signed-in users can read `dispatch_config` | Info | **Confirmed vulnerability** | Dispatch timing/batch/cooldown internals are exposed; no dispatch change made. |
| 42 | Anyone can read `testimonials` | Info | **False positive with evidence** | Published testimonial content is intentionally public. |
| 43 | Public file listing in `app-pdfs` | Info | **Requires further investigation** | Public document audience/listing requirement needs confirmation; duplicate group A. |
| 44 | Public file listing in `worker-photos` | Info | **Requires further investigation** | Public profile images may be intentional; verification material must be separated before any listing decision. |
| 45 | Public file listing in `ota-bundles` | Info | **Informational only** | Released artifacts can be public; internal channels must not inherit the same audience. |
| 46 | Second `app-pdfs` listing rule | Info | **False positive with evidence** | Duplicate of #43; underlying audience decision remains open. |
| 47 | Signed-in `legal-pdfs` listing rule | Info | **False positive with evidence** | Duplicate of broader #49; not an independent exposure. |
| 48 | Public file listing in `worker-upi-qr` | Info | **Confirmed vulnerability** | Five legacy objects and public access retained intentionally pending coordinated signed-image compatibility. |
| 49 | Public `app-pdfs` and `legal-pdfs` listing rule | Info | **Requires further investigation** | Broad shared rule for groups A+B; document audience must be confirmed before consolidation. |
| 50 | Third `app-pdfs` listing rule | Info | **False positive with evidence** | Duplicate of #43. |
| 51 | Fourth `app-pdfs` listing rule | Info | **False positive with evidence** | Duplicate of #43. |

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

## Current release impact

The two approved policy corrections require **no User App or Worker App update**. The staged `flats` and `app_config` corrections each require a **User App source update**, and a new User App AAB if native builds contain those readers; neither requires a Worker AAB. Admin whole-row management remains available under the proposals. Legacy QR storage remains unchanged.
