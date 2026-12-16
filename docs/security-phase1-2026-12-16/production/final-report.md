# Phase 1 controlled production deployment — final report

Date: 16 December 2026. Starting source: `30e1d483`.

## Outcome

Two database protections were newly deployed and remain live: quiz correct-answer protection and operational ingestion restrictions. `admin-token-health` already matched the secured handler before this task and was not redeployed. The FAQ change was rolled back immediately after its verification found a public-read regression; a corrected FAQ migration is staged but not deployed. QR storage was not changed.

No bookings, dispatch, prices, discounts, wallet operations, Razorpay or Cashfree behavior, earnings, payouts, OTP, attendance, availability, step tracking or bank scanning were changed. No real payment, payout or booking was initiated. No Android or iOS app was published.

## Individual deployment results

| Protection | Production action | Unauthorized verification | Authorized/compatibility verification | Final state |
| --- | --- | --- | --- | --- |
| Admin authorization for `admin-token-health` | No deployment: preflight found the secured handler already live. | Anonymous `GET limit=0` returns 401 `Unauthorized`; anonymous `POST limit=0` returns 405 `Method not allowed`; no Worker rows returned. | Seven Deno tests pass for anonymous, invalid, customer, Worker, ordinary Admin, privileged Admin, service-without-Admin and role-check-failure cases. Current Worker source sends the session token. Admin Panel snapshot has no caller. A live Admin session was not available for an end-to-end request. | Secured and unchanged during this task. Older installed diagnostic pages without a token require the current source at the next routine Worker release; normal Worker flows do not use this page. |
| Quiz correct-answer protection | Applied, explicitly removed residual anonymous function EXECUTE defaults, then aligned function bodies and Admin table grants with the reviewed source. | Anonymous direct question/answer reads and both RPC calls return 401/42501. Live RPC grants: anon false, authenticated true, service true. Learner direct score-write policies are absent. | Reviewed safe question fields and post-submission scoring response fingerprints are live. Admin authoring grants and service access remain. Isolated tests cover Worker submission/scoring, both Admin levels, customers, anonymous and service roles. Live table remains empty; no current app calls the RPCs. | **Deployed and verified within available identity limits.** Future Academy clients must use these RPCs before content is added. |
| Operational ingestion restriction | Applied independently. | Anonymous `events_ingestion` read returns 401/42501 and zero rows. | Admin-only read policy installed; authenticated SELECT grant retained for Admin policy evaluation; service role retains full access and the existing one row remains readable through the privileged verification connection. No User, Worker or Admin app reader was found. | **Deployed and verified.** |
| Active-only public FAQs | Initial policy removal applied, then immediately rolled back after public active reads returned 401. | Not left restricted. | Rollback restored the exact original four policies and original table ACL. Public active FAQ request again returns 200 with all four active rows; inactive filter returns zero rows. | **Rolled back; original exposure remains.** Corrected `004_faq_policy_scope_fix.sql` is staged only and awaits fresh approval. |
| QR storage | No deployment or policy change. | Not changed. | Live bucket remains public with five objects; zero live `workers.upi_qr_url` references. Coordinated Admin/User signed-image work remains separate. | **Unchanged and on hold.** |

## FAQ regression and corrected staged fix

Root cause: the original `admin_write_faqs` policy applies to PUBLIC and calls `is_admin()`. Anonymous users cannot execute `is_admin()`. The overlapping unconditional `public_read_faqs` policy previously masked that permission problem. Removing only the unconditional policy made the database evaluate the Admin function for anonymous FAQ reads, producing 401 responses.

The rollback restored `public_read_faqs` and public access. The new, undeployed `004_faq_policy_scope_fix.sql` removes both redundant policies: `admin_write_faqs` and `public_read_faqs`. It retains `faqs_admin_all` for authenticated Admin management and `faqs_public_read` for active-only public reads. Its targeted rollback restores both captured policies.

A new isolated test reproduces the anonymous `is_admin()` permission failure, proves the corrected policy preserves public active FAQs and Admin/service drafts, and proves its rollback. Do not rerun the combined `001_quiz_events_faq.sql`; quiz and ingestion are already installed and its original FAQ portion is superseded by `004`.

## Regression and production checks

- Focused PGlite suite: **15 tests passed**, covering anonymous, customer, Worker, ordinary Admin, privileged Admin and service roles; safe quiz delivery, server scoring, invalid/cross-lesson answers, direct score-write prevention, ingestion, FAQs, QR staging and rollbacks.
- `admin-token-health`: **7 Deno tests passed**, zero failures.
- Live anonymous HTTP checks: quiz table/RPCs and ingestion return 401; diagnostic returns 401/405; no Worker rows requested beyond a zero-limit diagnostic probe.
- Live read-only verification confirms reviewed quiz response markers, role grants, Admin authoring ACLs, ingestion service access, FAQ restoration and unchanged QR storage.
- Automatic app builds: **build OK** after the source/test changes.
- No live Admin or Worker session was available, so authorized production behavior is verified by policies/grants and isolated role tests rather than a real production session. No production fixture rows were inserted.

## Fresh security scan versus original 51 findings

Final scan: **49 active findings — 2 errors, 34 warnings, 13 info**. Original: **51 — 3 errors, 34 warnings, 14 info**. No findings were ignored, dismissed or marked fixed manually.

### Resolved

1. `academy_quiz_questions` public correct-answer exposure — the original error no longer appears; direct anonymous access and both anonymous RPC calls are denied.
2. `events_ingestion` public operational metadata exposure — the original info finding no longer appears; anonymous access is denied.

`admin-token-health` was verified separately as an Edge authorization issue; it was not responsible for a reduction in the 51-row database scan count.

### Unresolved

- Both FAQ findings remain because the affected change was rolled back. The corrected `004` package is not deployed.
- QR storage findings remain intentionally unchanged pending the signed-image handoff.
- `academy_lesson_targets` does not appear in the final scan, but its live `Workers view lesson targets` PUBLIC SELECT policy still exists. Treat it as unresolved rather than resolved by scanner omission.
- `worker_training_video_settings` remains reported and unchanged.
- All other unresolved and theoretical findings remain as classified in `docs/security-phase1-report-2026-12-16.md`.

### False positives / intentional findings

No new false positive was identified and no existing intentional finding was dismissed. The Phase 1 report's intentional public-content, lead-submission and public-document classifications remain unchanged. The generic scanner IDs for some rows are not stable between runs; target comparisons above use the actual table descriptions and live policies, not ID alone.

### Newly reported / scanner variation

The final scan now describes a signed-in read on `payout_notification_templates`. Its live policy was not changed by this deployment and should be investigated in Phase 2 rather than attributed to these fixes. This newly described row and the omission of `academy_lesson_targets` explain why raw ID-only comparison is unsafe; neither is counted as an approved-fix regression or resolution.

## Remaining production requirements and app updates

- **FAQ:** fresh approval is required for `004_faq_policy_scope_fix.sql`; deploy it separately and immediately test anonymous active FAQs, signed-in customers, both Admin levels, service access and its rollback.
- **QR:** complete and approve the coordinated Admin Panel/User App signed-image handoff before any bucket restriction.
- **User App AAB:** not required for the deployed quiz/ingestion fixes or the future FAQ policy fix. A future User AAB is required only if native QR readers change.
- **Worker AAB:** not required for quiz/ingestion/FAQ database protection or normal Worker functionality. Older installed Admin diagnostic pages need the already-prepared token-sending source in a future routine Worker release; no release was published now.
- **Admin Panel:** no compatibility change is required for quiz/ingestion. QR work requires a separate Admin web deployment later.

The migration runner reports 255 total database lint findings, including the two intentional signed-in SECURITY DEFINER quiz RPCs; anonymous EXECUTE warnings for those RPCs were cleared. Broader pre-existing lint and performance findings are outside this deployment and were not changed.

Phase 2 has not started.
