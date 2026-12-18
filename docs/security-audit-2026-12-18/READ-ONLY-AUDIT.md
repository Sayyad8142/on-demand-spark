# Separate read-only security audit — 18 December 2026

## Scope and decision

This audit is separate from the Availability work. No policy, function, grant, authentication setting, extension, storage rule or production row was changed. No finding was auto-fixed.

Evidence sources:

- Database linter run at 09:41 UTC: **190 security advisories** (165 WARN, 25 INFO), plus 595 performance advisories outside this report's scope.
- Current security scanner run at 09:41 UTC: **22 active findings** (2 ERROR, 8 WARN, 12 INFO).
- Read-only inspection of current policies, function definitions, function grants, table/column metadata and the materialized-view definition. No production row values or private records were retrieved.
- The deep scanner is unavailable outside the Lovable editor, so this is not a deep-scan or penetration-test certification.

The raw 190-item linter evidence is preserved in `database-advisories.txt`. The scanner and linter use different methods and must not be added together as though they were 212 distinct vulnerabilities.

## Severity method

- **High:** a current anonymous or broadly available path exposes private data or can perform a sensitive operation without a demonstrated authorization boundary.
- **Medium:** real metadata, enumeration, abuse or sensitive-configuration exposure exists, but impact is bounded or deployment-dependent.
- **Hardening / review:** the advisory identifies a risky shape or missing defense, but current evidence does not demonstrate exploitation.
- **Intentional public surface:** public access appears required by current product behavior; retain only after an owner-approved data and abuse review.

## A. Categorization of all 190 database advisories

| Count | Advisor category | Evidence-based exploitability | Affected functionality | Recommended remediation |
|---:|---|---|---|---|
| 25 | RLS enabled but no policy | **Not direct anonymous/authenticated access by itself.** All 25 tables have RLS enabled and no policies, which defaults ordinary table access to deny. Eleven have table grants, but RLS still applies. Server/service-role or SECURITY DEFINER paths require separate review. | Start/closing OTP controls, payout/IMPS records, performance-score state, practice pushes, voice calls, wallet requests and other server-owned records | Preserve fail-closed behavior. Document intended server-only ownership and audit every definer/server caller before adding any policy. Do not add blanket authenticated policies. |
| 2 | Extension installed in `public` (`http`, `pg_trgm`) | **Hardening, not a demonstrated exploit.** Neither `anon` nor `authenticated` has `CREATE` on `public`. | HTTP and trigram extension functions | Plan relocation to a dedicated schema with dependency, grant and installed-client compatibility checks; no uncoordinated move. |
| 1 | Materialized view exposed through the API | **Directly selectable aggregate metadata.** `community_hourly_availability` is selectable by anonymous and authenticated callers. It exposes community, service, IST hour, 30-day total/fulfilled/failed booking counts, fulfillment rate and computation time, not individual booking rows. | Community/hour demand and fulfillment analytics | Replace broad visibility with a minimal authorized reader or revoke API visibility after checking installed clients and Admin dependencies. |
| 14 | Anonymous-executable SECURITY DEFINER functions | **Mixed; grants alone do not prove a vulnerability.** Current definitions include intentional public configuration/counts, guarded helpers, validated telemetry and two enumeration/oracle shapes described below. | Login eligibility, booking offers, app updates, dispatch counts, scheduled supply, demand aggregates and telemetry | Review each function and revoke unnecessary anonymous execution only with compatibility checks. Keep identity/role checks server-side and minimize returned fields. |
| 145 | Authenticated-executable SECURITY DEFINER functions | **Broad attack surface, not 145 proven vulnerabilities.** All 145 have an explicit `search_path`. Of 79 `admin_*` routines, all 79 contain a recognized role/authorization guard (`is_admin`, `has_role`, role/JWT or equivalent). Forty-six other routines contain an obvious identity/admin check; the remaining 20 require dependency-level review rather than being labelled exploitable. | Admin operations, booking acceptance/rejection, OTP reads, earnings/payout readers, availability and configuration | Trace delegated guards, minimize grants and returned fields, and preserve installed-client contracts. Prioritize booking, OTP, refund and payout routines for manual authorization tests. |
| 1 | Email OTP expiry longer than recommended | **Conditional account-risk hardening.** No live login attempt was made. | Email-based authentication where enabled | Set an owner-approved shorter expiry in authentication settings after checking User/Admin flows. |
| 1 | Leaked-password protection disabled | **Conditional password-account hardening.** Worker phone OTP is not evidence that every other app lacks passwords. | Password-based User/Admin accounts, if used | Enable after confirming authentication-provider compatibility and User/Admin sign-in behavior. |
| 1 | Postgres security patches available | **Maintenance exposure; no exploit was tested.** Current reported version: `supabase-postgres-17.4.1.074`. | Whole database service | Schedule the provider-supported upgrade with backup, compatibility testing and rollback planning. |

Total: **25 + 2 + 1 + 14 + 145 + 1 + 1 + 1 = 190**.

### Anonymous SECURITY DEFINER functions: practical classification

| Function/group | Current evidence | Assessment |
|---|---|---|
| `check_worker_login_eligibility(text)` | Accepts a phone number and returns `not_registered`, `restricted` or `eligible`; no session guard in the function. | **Medium privacy/enumeration risk.** It supports the existing pre-OTP login experience, but can reveal account eligibility for supplied phone numbers. Do not silently remove it; design an owner-approved compatible flow. |
| `booking_offer_open(uuid)` | Returns only whether a supplied booking UUID is pending and unassigned. | **Low–medium booking-status oracle.** UUID knowledge is required and no customer/worker details are returned. Review necessity and callers before restricting. |
| `current_worker_id()`, `get_blocked_auto_cancels(integer)`, `get_most_requested_areas(integer)` | Current definitions contain session/admin boundaries; blocked-auto-cancel details require `is_admin()`. | **Guarded despite broad grant.** Test denial/authorization behavior before changing grants. |
| `report_app_client_event(...)` | Allowlisted app/platform/event names, bounded install/version/build/details sizes, ten-minute deduplication, hashed subject; anonymous insert is possible. | **Intentional telemetry with bounded spam/storage-abuse risk.** Do not treat it as arbitrary SQL or unrestricted table access. |
| `get_app_update_decision` overloads, `get_community_types()`, `get_payout_onboarding_policy()` | Public application/configuration readers used by installed clients. | **Usually intentional public configuration.** Confirm returned fields and write side effects per overload before recategorizing. |
| `get_dispatch_eligible_worker_count(...)`, `get_online_workers_count(...)`, `get_online_workers_count_core(...)`, `get_scheduled_slot_availability(...)` | Workforce/supply counts or slot availability rather than individual worker records. | **Business-metadata exposure.** Public booking compatibility may require some reads; minimize community/slot details where possible. |

### Authenticated SECURITY DEFINER review notes

A literal-keyword scan is not an authorization verdict. Several functions without an obvious inline guard delegate to another function:

- `try_accept_booking` delegates to `accept_booking_authoritative`; v2 accept/reject first call `_validate_offer_action` and then authoritative accept/reject helpers.
- `get_my_start_otp` delegates to `_start_otp_for_customer` with `get_profile_id()`.
- `retry_cancellation_refunds` requires `_cancel_caller_is_privileged()` before writes.
- `worker_phone_exists` requires `verified_worker_phone_matches()` before reading worker existence.
- `admin_set_payout_programme` uses `has_role(auth.uid(), 'admin')`, requires a reason, allowlists setting names, uses `%I` for the identifier and a fixed typed value cast.

These paths must be tested through their delegated guards; none should be called safe solely because it is named `admin_*` or vulnerable solely because the linter sees an authenticated grant.

## B. Categorization of the 22 current scanner findings

### Errors — 2

| Finding | Actual exploitability and affected data | Recommendation |
|---|---|---|
| Anyone can read every `flats` record | **Confirmed broad read policy.** Both public read policies use `true`; anonymous SELECT is granted. Community/flat inventory is exposed without signing in. No resident names or phone values were queried in this audit. | Continue the existing staged compatibility-safe restriction: minimal public readers first, verify User/Admin and installed-app registration/booking admission, then restrict base-table access. Do not stack conflicting privacy packages. |
| Anyone can see phone numbers in `app_config` | **Confirmed broad read policy.** Public SELECT is `true`, exposing all readable configuration values rather than only intended support information. A phone number may be intentional public support content, but the all-row/all-key policy is broader than necessary. | Replace broad table reads with a minimal public configuration reader after compatibility checks; keep Admin writes guarded and never place secrets in public configuration. |

### Warnings — 8

| Finding | Assessment | Recommendation |
|---|---|---|
| `admin_set_payout_programme` uses dynamic SQL | **No injection demonstrated in the current definition.** Admin role, reason requirement, setting allowlist, quoted identifier and typed casts are present. | Keep as guarded dynamic SQL; add focused authorization/allowlist tests when next changed. No Availability-related fix. |
| Anyone can add `contact_leads`, `leads`, `callback_requests` or `faq_feedback` (4 findings) | **Public insert is real and appears form-driven.** Current read policies are Admin-only; primary demonstrated risk is spam/junk/storage abuse, not public reading of submissions. | Preserve form delivery while reviewing input validation, bot/abuse controls and retention. Do not convert these into public reads. |
| Signed-in users can read `app_bundles` | **Authenticated metadata/artifact exposure; sensitivity depends on columns and bundle purpose.** | Return only release fields required by installed apps; verify no signing material, private source or secrets are exposed. |
| Anyone can read `settings` | **Broad public configuration read; exploitability depends on actual values.** | Inventory keys without publishing sensitive values, then expose only intentional public settings through a minimal reader. |
| Anyone can read `banners` | **Likely intentional public marketing content.** | Retain public read only for approved public fields; keep Admin write policy. |

### Informational — 12

| Finding/group | Assessment | Recommendation |
|---|---|---|
| Leaked-password protection disabled | Conditional hardening for password accounts. | Enable after User/Admin compatibility verification. |
| Anyone can read `app_update_configs` | Usually intentional for update decisions; review returned operational fields. | Prefer the existing bounded update-decision RPC and minimize direct table exposure after oldest-client checks. |
| Anyone can read `testimonials` | Usually intentional public content. | Keep only approved marketing fields public. |
| Storage listing findings (9) | Listing names can reveal object structure even when object content is protected. Findings cover repeated `app-pdfs` listings plus `worker-photos`, `ota-bundles`, signed-in `legal-pdfs`, `worker-upi-qr`, and shared `app-pdfs`/`legal-pdfs` listings. Worker photos and historical UPI QR paths deserve greater privacy weight than public documents. | Separate intentional public documents from private worker artifacts; preserve legitimate historical QR compatibility and verify signed URL/list behavior before tightening. |

## Prioritized remediation plan — approval required before changes

1. **High priority:** finish the staged `flats` and `app_config` minimal-reader transition, including User, Worker, Admin and oldest-installed-app compatibility.
2. **Next:** decide whether community/hour fulfillment aggregates and public workforce counts are intended public data; restrict or minimize if not.
3. **Next:** review phone-eligibility enumeration and booking-offer status oracles without breaking sign-in recovery or dispatch.
4. **Next:** audit `settings`, storage listing and worker-photo/legacy-QR exposure by actual fields and object purpose.
5. **Ongoing hardening:** authorization-test delegated definer guards, remove unnecessary grants only with compatibility evidence, schedule the Postgres patch, and review authentication settings.
6. **Low risk / intentional surfaces:** document public banners, testimonials, app-update metadata and lead-form inserts; manage abuse without exposing submissions.

## Audit limitations

- No real customer, worker, bank, payout, OTP or booking row values were used for exploitation tests.
- No authorized Worker/Admin session was available in this environment; authorization conclusions above come from current policy/function evidence, not a full session matrix.
- No physical Android device is attached; this audit does not certify device behavior.
- No automatic remediation, migration, grant change, function replacement, authentication-setting change or storage-policy change was performed.
