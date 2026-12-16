# Phase 1 security correction package — staged only

Nothing in this directory has been executed or deployed. Production migration, Edge deployment, storage-policy changes and publication require separate owner approval.

## Source correction completed independently

`admin-token-health` now verifies a bearer session with Supabase Auth and calls `is_admin()` using that caller's token. Only after both checks pass does it construct the service-role client. Anonymous callers and valid non-Admin sessions receive 401/403 without a privileged read. The browser diagnostic sends its current session token. Deploy `admin-token-health` only after approval; its current production deployment remains vulnerable until then.

## Database corrections staged in `001_quiz_events_faq.sql`

- Removes learner access to `academy_quiz_questions`, including `correct_option` and answer-revealing explanations. Admin authors and the service role retain their existing access.
- Adds `get_academy_lesson_quiz(uuid)`, which derives the worker from the verified session and returns only safe question fields for an active lesson.
- Adds `submit_academy_lesson_quiz(uuid,jsonb)`, which validates the exact question set and A/B values, calculates the score on the server, and only then returns correct options and explanations. It accepts no score, pass flag or worker ID from the client.
- Removes direct learner progress INSERT/UPDATE policies so a learner cannot write a score or completion directly. Own-progress SELECT and Admin/service management remain.
- Makes `events_ingestion` readable only by Admins and internal services.
- Removes the overlapping unrestricted FAQ policy; anonymous and signed-in public readers retain active FAQs, while Admins/services retain drafts.

No current Worker source reads Academy questions, so there is no existing Worker screen to migrate. Use the two RPCs for the future Academy client before adding questions. User App FAQ content is local static content and is unaffected by the database FAQ policy.

## QR correction staged in `002_worker_upi_qr_private.sql`

Live dependency verification found five historical objects, zero `workers.upi_qr_url` values, and 51 workers with other legacy UPI fields. It also found source dependencies that matter before future uploads:

- Admin `WorkerQRUpload.tsx` uploads through `admin-upload-qr` and renders the returned public URL.
- User App `ActiveBookingCard.tsx` and `BookingCard.tsx` read `upi_qr_url` for direct worker payment display.
- The Worker App no longer actively collects UPI QR data and has no runtime `worker-upi-qr` read.

The migration preserves every object and existing owner-folder policy, adds Admin read access, removes public read/enumeration and makes the bucket private. Its guard stops if any new `upi_qr_url` appears before execution.

**Do not execute the QR migration while the existing Admin public-URL writer is still in use.** First coordinate the signed-image handoff below, or keep QR upload disabled. Other legacy UPI text/payload fields and all payout behavior are untouched.

## Required QR compatibility handoff

1. Change Admin upload handling to store an object key, not a persistent public URL. Return a short-lived signed URL for the Admin preview.
2. Add an authorized read path for Admin and the owner worker. Add a separate customer read path only after deriving the customer from the verified session and proving the booking is assigned to that customer and worker.
3. Update both User App QR readers to obtain a fresh signed image URL through that authorized path. Do not expose the service role or accept an arbitrary worker/object key.
4. Preserve text UPI ID/payload fallback and test no-image, expired-link, wrong-customer, wrong-worker, Admin and owner cases.
5. Deploy the compatible Admin/User changes before restricting the bucket; then run `002`, its verification, and a real authorized image-read check.

This handoff requires a User App source update and therefore a new User App AAB if native User builds include those readers. No Worker AAB is required for the storage-only change. The Admin Panel needs a web deployment, not an AAB.

## Approval-gated order

1. Back up and record current policies/function definitions. Do not reuse any prior migration approval.
2. Independently deploy and verify `admin-token-health` after approval.
3. Apply `001_quiz_events_faq.sql`, then `003_verification.sql`; test Admin authoring and the two Academy RPCs with synthetic accounts.
4. Complete the QR handoff before applying `002_worker_upi_qr_private.sql`; run `003_verification.sql` again.
5. Use the matching rollback only for a targeted emergency restore. Both rollbacks reopen the old exposure and therefore also require approval.

No payout, Cashfree, Razorpay, wallet, booking, dispatch, OTP, attendance, availability or bank-scanning file is changed by this package.
