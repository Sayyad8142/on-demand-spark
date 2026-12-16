# Security follow-up report — 16 December 2026

Starting source: `40e61d90`. Scope: corrected FAQ deployment, academy lesson-target and payout-template investigations, legacy QR dependency review, and Administrator verification requirements. No pricing, wallet, booking, dispatch, payment, payout processing, earnings, OTP, attendance, step-counter or bank-scanning behavior was changed. No application was published.

## 1. FAQ production deployment

### Compatibility and regression preflight

The live preflight confirmed the original four policies and table ACL, four total/active FAQ rows, anonymous users unable to execute `is_admin()`, and authenticated users able to execute it. Current User App FAQ screens use local content; current Worker source and bundled application contain no FAQ-table reader. No Admin Panel FAQ-table reader was found. Retaining the active-only public policy and existing table grants also preserves compatibility for older clients that read active FAQs directly.

The isolated suite reproduced the previous anonymous `is_admin()` failure and verified the corrected policy with anonymous, customer, Worker, ordinary Admin, privileged Admin and service roles. A separate synthetic lifecycle test proved Admin create, edit, publish, unpublish and draft viewing; customers cannot create and Workers cannot reactivate FAQs.

### Production result

`004_faq_policy_scope_fix.sql` was deployed independently. It removed only `admin_write_faqs` and `public_read_faqs`; no FAQ row or table grant changed.

| Check | Production result |
| --- | --- |
| Anonymous active FAQ read | HTTP 200; four active rows returned |
| Anonymous inactive-only read | HTTP 200; zero rows returned |
| Anonymous unrestricted read | HTTP 200; only the same four active rows returned |
| Remaining policies | `faqs_public_read` for active public reads; `faqs_admin_all` for authenticated Admin management |
| Content preservation | Four total rows before and after; all four remain active |
| Admin-policy permission regression | Resolved: anonymous requests no longer evaluate the PUBLIC Admin policy |
| Rollback | Not required; no regression observed |

Authenticated Administrator production writes were not attempted because they would change live content and no Admin session was available. The complete lifecycle passed in isolated tests; manual production verification steps are listed below.

## 2. Updated security scan

Fresh post-FAQ scan: **48 active findings — 2 errors, 33 warnings, 13 info**, down from 49. The unrestricted FAQ exposure is no longer reported. No finding was ignored, dismissed or manually marked fixed.

The scanner no longer reports `academy_lesson_targets`, but independent live verification below confirms its public policy still exists. It is **not resolved**. `payout_notification_templates` remains reported. `worker_training_video_settings` remains reported and unchanged. QR findings remain unchanged.

## 3. Academy lesson targets

### Live evidence

- Columns: `lesson_id`, `target_type`, nullable `target_value`, plus `id` and `created_at`.
- `target_type` values: `all`, `service`, `community`, `worker`, `city`.
- `target_value` can contain an individual Worker UUID, community identifier, city or service-specific assignment. This can reveal Worker-specific or internal targeting rules when rows exist.
- Current row count: **0**, so no current target value was exposed.
- `Workers view lesson targets` still grants unrestricted SELECT to PUBLIC. Anonymous API access returned HTTP 200 with zero rows, proving the public path remains available.
- No direct application reader was found in current Worker, User or Admin Panel source. Generated types are schema declarations, not application dependencies.

### Classification and staged correction

This is an **unnecessary public-access policy with future targeting-disclosure risk**, not a current data leak because the table is empty. Public access is not required by any discovered app.

`005_academy_lesson_targets_private.sql` is staged only. It removes the unrestricted PUBLIC read policy and anonymous table privileges while preserving authenticated Administrator management and service-role access. Its targeted rollback restores the captured public policy and anonymous grants. Synthetic tests prove anonymous denial, customer/Worker empty reads, both Admin levels and service reads, Admin creation, Worker write denial and rollback.

**Not deployed.** A future Worker Academy experience should receive session-derived eligible lessons from a server function rather than reading raw targeting rules.

## 4. Payout notification templates

### Live evidence

- The table contains **57 rows: 19 template keys in English, Hindi and Telugu**.
- Rows contain generic titles/bodies and placeholders such as `{amount}`, `{paid_at}`, `{reason}` and `{limit}`. They do not contain a specific Worker's balance, bank details, earnings or payment transaction.
- `Signed-in read payout notification templates` allows every authenticated role to read every template. Anonymous API access returned HTTP 200 with zero rows because RLS excludes anonymous users.
- No direct User, Worker or Admin application table reader was found.
- Live database functions `_notify_payout_localized` and `_notify_payout_localized_hold` read the templates. Both are SECURITY DEFINER and executable only by `service_role`; anonymous and authenticated EXECUTE are false. Notification rendering therefore does not need signed-in base-table access.

### Classification

The finding is **confirmed unnecessary signed-in access**, not a false positive. It is a low-sensitivity content disclosure, not a demonstrated payout-processing vulnerability: templates have no payment authority and contain no actual Worker transaction data.

Proposed future correction: remove the signed-in whole-table read policy and authenticated base-table SELECT grant while preserving the server-side localization functions and service-role access. Before deployment, run simulated notification-rendering tests for all 19 keys and three languages without initiating a payout. **No policy, template, notification or payout behavior was changed in this task.**

## 5. Legacy QR storage

### Dependency findings

Zero live `workers.upi_qr_url` values does **not** prove the five objects are unused:

- Current Worker still exposes `/admin-upload-qr`; `AdminUploadQr.tsx` calls `admin-upload-qr` and links the returned public URL.
- Current Admin Panel `WorkerQRUpload.tsx` reads QR URLs, calls the same writer and renders its `publicUrl`. `workerProfileExport.ts` exports QR URLs, creating possible external/cached references.
- Current User App booking cards still read `upi_qr_url` and derive image URLs. The derived URLs are not consumed further in those files, and no importer of `WorkerQrModal.tsx` was found; this is residual/dormant functionality, not proof of an active image-payment flow.
- Historical Worker signup/profile versions uploaded public QR objects and updated the profile separately. An upload could remain orphaned when the profile update failed. Historical public URLs may also be cached or exported.
- User and Admin snapshots have no Git history, so their older installed-version behavior could not be independently enumerated. Worker history confirms multiple upload/removal/revert generations.
- No storage request telemetry was available to prove whether individual objects are still requested. No object content or private filename was read.

### Recommendation

**Retain the objects now; restrict access only through the coordinated compatibility handoff, then archive privately after access/retention review. Do not delete them based on the zero-reference count.**

Before restriction: replace public URLs with canonical object keys and short-lived signed URLs; secure or retire both Worker and Admin upload entry points; authorize Admin/owner reads; derive any customer read from a verified booking relationship; assess supported historical User App versions and exported/cached URLs; and run authorized image-read tests. The current public bucket, five objects and policies remain unchanged.

## 6. Remaining authenticated Admin checks

No service-role key, database password, production OTP or payment credential should be shared. Use synthetic data and staging where possible.

| Check | Required access and exact manual action |
| --- | --- |
| Live `admin-token-health` authorization | Sign in to the current token-sending Worker diagnostic with an ordinary Admin account and then a privileged Admin account; both should load the diagnostic. A customer or Worker account must be denied. Older installed builds without the token change are expected to return 401. If I should run the browser check, sign in to the preview with the authorized Admin account and provide synthetic non-Admin accounts in staging. |
| FAQ production publishing lifecycle | Using an authorized Admin session, create a uniquely named synthetic draft, verify it is not public, edit and publish it, verify public visibility, unpublish it, verify it disappears publicly, then delete the synthetic row. Repeat with the other Admin privilege level if their intended permissions differ. No current Admin Panel FAQ screen was found, so this requires the existing Admin data client/SQL interface or a deliberately added Admin FAQ screen; no such UI was added here. |
| Quiz authorized end-to-end flow | In staging, provide synthetic ordinary/privileged Admin and Worker accounts plus an active synthetic lesson. Admin authors questions; Worker receives no answers before submission; submission saves server-calculated progress and reveals answers only afterwards. Customer and other Worker direct reads must fail. |
| Staged lesson-target correction | Before any future deployment, use staging Admin accounts to create/edit targets and synthetic customer/Worker accounts to confirm raw target reads return no rows. Do not add production targeting rows solely for this check. |
| Future QR signed-image handoff | After implementation, an Admin previews a signed image; an owner Worker can read only their image; a synthetic customer can read only a booking-related image; expired links and wrong-user access fail. No real payment is needed. |
| Future payout-template restriction | No Admin session is required. Run simulated server-side rendering for every template/language and verify signed-in clients cannot read the base table; do not initiate a payout. |

## 7. Regression results and application updates

- **17 focused PGlite tests passed**, including FAQ public/Admin lifecycle, the previous FAQ regression, lesson-target restriction and rollbacks, quiz, ingestion and staged QR cases.
- The previously run **7 `admin-token-health` Deno tests** remain passing evidence; no diagnostic source changed in this follow-up.
- Automatic application builds: **build OK**.
- **FAQ:** no User or Worker application update required.
- **Lesson targets:** no current application update required; future Worker Academy delivery must use a secure server response.
- **Payout templates:** no application update required for a future policy-only restriction because delivery is server-side.
- **QR:** future restriction requires coordinated Admin web and current Worker upload-writer changes. User App/native update requirements depend on whether dormant QR functionality is retained and which historical installed versions remain supported.

Phase 2 pricing/wallet work has not started. No production correction was made beyond the approved FAQ policy fix.
