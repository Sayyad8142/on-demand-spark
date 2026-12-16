# Approved permission corrections — final production report

Date: 16 December 2026. Starting source: `2aac7f85`. Only the approved Academy lesson-target and payout-notification-template read policies were deployed. No QR, booking, dispatch, pricing, wallet, Razorpay, Cashfree, NEFT, earnings, OTP, attendance, availability, step-counter or bank-scanning behavior was changed. No real booking, payment, payout or notification was initiated, and no application was published.

## 1. Academy lesson targets — deployed and verified

`005_academy_lesson_targets_private.sql` executed successfully at **11:34:39 UTC** after compatibility checks and isolated role tests.

| Check | Production result |
| --- | --- |
| Anonymous API | **HTTP 401**, permission denied for `academy_lesson_targets` |
| Remaining policy | Only `Admins manage lesson targets` |
| PUBLIC/anonymous table privileges | Removed |
| Administrator access | Authenticated Administrator policy preserved; ordinary/privileged Admin reads and management passed isolated fixtures |
| Internal service access | `service_role=arwdDxtm/postgres` preserved; privileged read confirms access |
| Worker Academy compatibility | No current Worker, User or Admin runtime table reader exists; no installed workflow was removed |
| Data preservation | Table remains empty; no rows or lesson definitions changed |
| Rollback | Not required; no regression observed |

## 2. Payout notification templates — deployed and verified

`006_payout_notification_templates_private.sql` executed successfully at **11:35:08 UTC**. It replaced only the unrestricted signed-in SELECT policy with an authenticated Administrator read policy. It did not alter table grants or add Administrator write privileges.

| Check | Production result |
| --- | --- |
| Ordinary signed-in read policy | Removed |
| Administrator read | `Admins read payout notification templates` uses `public.is_admin()`; both Admin levels passed isolated tests |
| Anonymous API | HTTP 200 with **zero rows**, unchanged externally visible behavior |
| Internal notification services | Both localization functions remain SECURITY DEFINER with `search_path=public` and EXECUTE only for `postgres` and `service_role` |
| Template management | Existing service-role ALL permission preserved; no new Admin write access introduced |
| English/Hindi/Telugu content | **19 keys per language, 57 total rows** before and after |
| Content fingerprint | `ae63c1ca089ae5e29ec2f90611ab1f6c` before and after |
| Simulated delivery | All **19 keys × 3 languages** rendered after the correction; three localized hold scenarios also passed |
| Real payout/delivery | Not initiated; production delivery behavior is supported by unchanged functions/ACLs and simulation, not a live payout test |
| Rollback | Not required; no regression observed |

One initial isolated hold assertion encountered PGlite's unused `#` placeholders in `to_char`; the assertion was corrected for that local formatting difference. No application or production function was changed.

## 3. Fresh scan and consolidated tracker

The post-correction scan contains **47 active findings: 2 errors, 32 warnings and 13 info**, down from 48. Comparison with the immediately preceding scan shows:

- Resolved from the scanner: signed-in whole-table read of `payout_notification_templates`.
- New scanner findings: **none**.
- `academy_lesson_targets` remains absent from the scanner and is independently production-verified restricted.
- No finding was ignored, dismissed or manually marked fixed.

Every original finding and the additional Academy/Edge items are classified in `consolidated-security-tracker.md` as resolved/production-verified, confirmed vulnerability, pending deployment, false positive with evidence, requires further investigation or informational only. Legacy QR storage remains unchanged and confirmed unresolved.

The migration runner continues to report **255 pre-existing lint findings**; neither migration introduced them. They were not changed under this scoped task and can be reviewed separately.

## 4. Two remaining errors — proposals only

| Finding | Root cause and exploitability | Business/security impact | Recommended correction | Compatibility / application update |
| --- | --- | --- | --- | --- |
| **Anyone can read every record in `flats`** | Two PUBLIC SELECT policies and anonymous table privileges expose all 6,768 rows, including 4,068 size values. Anonymous read is confirmed. | Property-unit/layout and size enumeration across 5 communities/32 buildings; no resident PII established. | Undeployed `007`: five-field public selection RPC, session-derived own-flat-size RPC, remove public base-table reads, preserve Admin/service management. | Current User App directly reads flats. Migrate `useFlats`/`useFlatSize` first; User source update required, User AAB if native readers ship. No Worker AAB. |
| **Anyone can see the phone numbers in `app_config`** | PUBLIC and authenticated whole-row reads expose all 33 fields. Anonymous read is confirmed; support-phone wording is partly intentional, but operational fields are overexposed. | Read-only reconnaissance into dispatch/payment/feature and Worker-release controls; no anonymous write path found. | Undeployed `008`: allowlisted public configuration RPC, Admin-only whole-row read, scoped Admin update, unchanged service access and values. | Current User App reads the table directly. Migrate both config hooks first; User source update required, User AAB if native readers ship. No Worker AAB. |

Detailed field classifications, rollout order and rollback boundaries are in `two-error-proposals.md`. **Superseded design note:** the original session-based own-flat-size RPC described above was later found incompatible with the User App's Firebase-only browser identity. It has been removed in favor of a Firebase-verified Edge Function and two-stage `007`/`007B`, `008`/`008B` packages. All versions remain source-only and undeployed. Base-table restrictions must wait for coordinated User App changes, installed-version decisions and separate approval.

## 5. Regression results

- Full sequential Worker regression: **163 files / 1,615 tests passed**, no failures or timeouts.
- Final focused security run: **24 tests passed** across three files.
- This includes 17 existing Phase 1 policy tests, four deployed-template tests and three isolated `007`/`008` proposal tests.
- Anonymous, customer, Worker, ordinary Administrator, privileged Administrator and internal service roles are covered.
- Simulated notification tests use only synthetic rows and event sinks; no real payout or notification occurred.
- Automatic preview builds: **build OK**. No runtime error log was present.

## 6. Required next decisions

1. Review the undeployed `007`/`008` proposals and authorize a separate User App migration if desired; do not apply their base-table restrictions first.
2. Keep legacy QR storage unchanged until current/historical dependencies and signed-image compatibility are resolved.
3. Authenticated production Admin spot-checks remain optional manual verification: lesson-target management and template reading. Isolated tests passed; no production content was created for these checks.

Phase 2 pricing or wallet modifications have not started.
