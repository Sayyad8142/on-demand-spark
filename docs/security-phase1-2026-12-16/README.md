# Phase 1 security correction package

## Production status — 2026-12-16

- `admin-token-health` already matched the secured handler before the approved deployment began: anonymous `GET limit=0` returned 401 and `POST limit=0` returned 405 with no Worker rows. It was not redeployed. The reviewed source and rollback fingerprints are recorded in `production/preflight.md`.
- Quiz answer protection and `events_ingestion` restrictions are deployed and verified. The quiz functions were aligned with the reviewed source in this directory, including Administrator authoring permissions and explicit anonymous EXECUTE revocation.
- The first FAQ policy removal caused public active FAQ reads to fail because the redundant `admin_write_faqs` PUBLIC policy invokes `is_admin()`, which anonymous users cannot execute. That FAQ change was rolled back immediately and public access was restored.
- The corrected `004_faq_policy_scope_fix.sql` is now **deployed and verified**: anonymous active reads return four rows, inactive requests return none, and only `faqs_admin_all` plus active-only `faqs_public_read` remain.
- `005_academy_lesson_targets_private.sql` is **deployed and verified**: anonymous API access returns 401, only the Administrator policy remains, service access is preserved and the table remains empty.
- `006_payout_notification_templates_private.sql` is **deployed and verified**: ordinary signed-in users no longer have a read policy, Administrators retain reads, service-only notification functions are unchanged, and all 57 templates retain fingerprint `ae63c1ca089ae5e29ec2f90611ab1f6c`.
- The fresh scan has **47 findings: 2 errors, 32 warnings and 13 info**. The payout-template warning is resolved; no new finding appeared. See `production/consolidated-security-tracker.md`.
- `007`/`008` are now **Stage A reader-only proposals**; `007B`/`008B` are the separate base-table restrictions. All remain undeployed. The User App and Admin compatibility handoffs are isolated-tested; Stage B requires native oldest-supported-app checks and separate approval. `009_public_access_verification_PROPOSED.sql` is read-only post-deployment verification.
- QR storage remains unchanged. Do not execute `002_worker_upi_qr_private.sql` until the coordinated Admin/User signed-image handoff is complete and separately approved. The follow-up review recommends retention now and private archival only after compatibility and access review.

Do not rerun `001_quiz_events_faq.sql` against production. Its quiz and ingestion changes are already installed, and its original FAQ portion was rolled back. See `production/` for the captured preflight, individual rollbacks and final execution report.

## Source corrections

`admin-token-health` verifies a bearer session with Supabase Auth and calls `is_admin()` using that caller's token. Only after both checks pass does it construct the service-role client. Anonymous callers and valid non-Admin sessions receive 401/403 without a privileged read. The current browser diagnostic sends its session token; older installed diagnostic pages that send no token cannot use the secured endpoint.

The quiz correction:

- Removes learner access to `academy_quiz_questions`, including `correct_option` and answer-revealing explanations. Admin authors and the service role retain their existing access.
- Adds `get_academy_lesson_quiz(uuid)`, which derives the worker from the verified session and returns only safe question fields for an active lesson.
- Adds `submit_academy_lesson_quiz(uuid,jsonb)`, which validates the exact question set and A/B values, calculates the score on the server, and only then returns correct options and explanations. It accepts no score, pass flag or worker ID from the client.
- Removes direct learner progress INSERT/UPDATE policies so a learner cannot write a score or completion directly. Own-progress SELECT and Admin/service management remain.

No current Worker source reads Academy questions, so there is no existing Worker screen to migrate. Use the two RPCs for the future Academy client before adding questions.

`events_ingestion` is readable only by Admins and internal services. Current User, Worker and Admin snapshots contain no application reader.

User App FAQ content is local static content and is unaffected by the database FAQ policy. The staged FAQ correction preserves direct active-only table reads for any other current clients.

## QR correction remains staged

Live dependency verification found five historical objects, zero `workers.upi_qr_url` values, and 51 workers with other legacy UPI fields. It also found source dependencies that matter before future uploads:

- Admin `WorkerQRUpload.tsx` uploads through `admin-upload-qr` and renders its returned public URL.
- User App `ActiveBookingCard.tsx` and `BookingCard.tsx` read `upi_qr_url` for direct worker payment display.
- The Worker App no longer actively collects UPI QR data and has no runtime `worker-upi-qr` read.

The QR migration preserves every object and existing owner-folder policy, adds Admin read access, removes public read/enumeration and makes the bucket private. Its guard stops if any new `upi_qr_url` appears before execution.

**Do not execute the QR migration while the existing Admin public-URL writer is still in use.** First coordinate the signed-image handoff below, or keep QR upload disabled. Other legacy UPI text/payload fields and all payout behavior are untouched.

## Required QR compatibility handoff

1. Change Admin upload handling to store an object key, not a persistent public URL. Return a short-lived signed URL for the Admin preview.
2. Add an authorized read path for Admin and the owner worker. Add a separate customer read path only after deriving the customer from the verified session and proving the booking is assigned to that customer and worker.
3. Update both User App QR readers to obtain a fresh signed image URL through that authorized path. Do not expose the service role or accept an arbitrary worker/object key.
4. Preserve text UPI ID/payload fallback and test no-image, expired-link, wrong-customer, wrong-worker, Admin and owner cases.
5. Deploy the compatible Admin/User changes before restricting the bucket; then run `002`, its verification, and a real authorized image-read check.

This handoff requires a User App source update and therefore a new User App AAB if native User builds include those readers. No Worker AAB is required for the storage-only change. The Admin Panel needs a web deployment, not an AAB.

## Remaining approval-gated work

1. Complete the QR handoff before applying `002_worker_upi_qr_private.sql`; run `003_verification.sql` and a real authorized image-read check.
2. Use `user-app-compatibility/` and `admin-compatibility/` for coordinated source preparation. Apply Stage A `007`/`008` and the Firebase-verified own-size function before releasing updated User Apps; apply `007B`/`008B` only after oldest-supported physical app checks and separate approval. The latest Admin project's separate partial privacy package conflicts and must not be stacked; see `production/two-error-proposals.md`.
3. Use targeted rollbacks only for an emergency restore. They reopen the old exposure and therefore require approval unless immediate rollback is needed to stop a regression.

No payout, Cashfree, Razorpay, wallet, booking, dispatch, OTP, attendance, availability or bank-scanning file is changed by this package.
