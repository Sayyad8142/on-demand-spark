# Worker login — final verification report

Date: 17 December 2026  
Checkpoint continued: `a46b2efa` (`Fix login eligibility handoff and OTP cancellation`)  
Final verification commit: recorded in the accompanying delivery response.

## Decision: NO-GO for production release

The application implementation and automated verification are complete, but the two required eligibility functions are still absent from the live production database. Registered workers therefore cannot currently pass the pre-OTP eligibility check through the app. Production SQL installation, real-SMS/provider-log verification and physical Android verification remain approval-gated. Nothing was published and no production migration ran.

## Direct answers

| Question | Confirmed answer |
| --- | --- |
| Actual root cause | `public.check_worker_login_eligibility(text)` and `public.get_my_login_eligibility()` are not installed. The live anonymous precheck returns HTTP 404 / `PGRST202`; the app correctly treats that as a technical failure and refuses OTP. |
| App connected to the correct project | Yes. The app configuration targets the same connected project that was queried. |
| Both required RPCs installed live | **No.** Fresh `to_regprocedure` checks returned null for both signatures. |
| Is `8367561667` registered? | **Yes.** Exactly one live worker row exists, stored as `+918367561667`; it is linked, approved and not blocked. Its confirmed Auth phone has the same normalized digits. No duplicate normalized live-phone group exists. |
| Can registered workers receive OTP and log in now? | **Not through the current live app flow.** The missing precheck blocks OTP before Supabase Auth is called. A simulated eligible browser response produced exactly one OTP request and opened Verify OTP; real SMS and post-OTP login remain unverified until installation. |
| Automatic unregistered handoff | The corrected UI automatically selects Create new account, prefills the same number and shows the small translated informational message. Fresh simulated `not_registered` checks passed in English, Hindi and Telugu. A live `not_registered` response cannot be obtained until the RPC is installed. |
| Duplicate red notifications removed | Yes for the corrected eligibility/handoff flow. The fresh technical-failure check showed exactly one inline alert with Retry; unregistered handoffs showed zero red alerts and zero duplicate toast errors. |
| Unregistered login OTP prevention | Instrumented tests and simulated browser responses produced zero `/auth/v1/otp` requests. The live missing-function path also produced zero OTP requests. Live verification of an actual `not_registered` answer awaits installation. Direct calls to Supabase's public OTP endpoint outside the app remain a separate provider limitation. |

## Live, read-only production evidence

- Both required function signatures remain absent.
- The reported number maps to one live worker, not an unregistered number.
- Worker linkage exists; the Auth user exists and has a confirmed phone. Exact string formatting differs, but normalized phone digits match, so this is not a recovery-required mismatch.
- Live worker aggregate: 51 non-deleted rows, all 51 canonical `+91` phone strings, zero duplicate normalized phone groups, four blocked rows and zero suspended rows.
- `workers`, `bookings` and `booking_requests` have RLS enabled.
- The deployed verified-phone wrapper and private helper were read. The private helper requires the caller's own `auth.users` row, a non-null `phone_confirmed_at` and a normalized phone match.
- The authenticated role can execute the verified-phone helper and legacy post-OTP phone check; anonymous callers cannot.
- No worker, Auth, booking, payment or configuration row was changed.

## Fresh browser evidence — live versus simulated

### Real connected backend

For registered number `8367561667`, the app made the real eligibility request, received HTTP 404 and logged only sanitized provider code `PGRST202`. It displayed one inline “Unable to check your account. Please try again.” message with Retry and made **zero** `/auth/v1/otp` requests. No real SMS was sent.

### Simulated network responses

These checks used browser request interception, not real SMS:

- Eligible: one eligibility request preceded exactly one OTP request; Verify OTP opened.
- Unregistered: automatic Create-new-account selection, exact same-number prefill and one informational status message in English, Hindi and Telugu; zero red alerts and zero OTP requests.
- Temporary 503 followed by Retry: recovered into the same prefilled signup handoff; two eligibility attempts and zero OTP requests.
- Switching Login/Create-new-account tabs cleared old informational/error messages.
- Screenshots were visually inspected; the pink-and-white inline presentation has no duplicate large red notification.

The earlier OTP-send race evidence remains applicable: an abandoned send cannot navigate late or overlap another send; only a deliberate later retry creates the second request.

## Migration and rollback safety

Exact installation file: `001_login_eligibility.sql`  
SHA-256: `f7e519837c2eecb0edf4f3506b64bd28b77b74d99ab3eabceb6223c25bb4a415`

Exact rollback file: `ROLLBACK.sql`  
SHA-256: `61bcd55f91bf09ac12592520e4c6325dc2f8eb9e96d6c2b1a4fb50a2a275437d`

### Installation safety properties

- One additive transaction with five-second lock and two-minute statement timeouts.
- Aborts instead of overwriting either function if the live baseline changes.
- Creates only the two functions; no worker rows, tables, grants on tables, RLS policies, Auth settings or booking/payment contracts change.
- Anonymous precheck returns only `contract_version` and one minimal status. It never returns a worker/login ID, name, reason or profile.
- Both functions are stable, security definer and use an empty pinned search path.
- Anonymous/authenticated execution is granted only to the precheck; the own-session recheck is authenticated-only and accepts no supplied phone, worker or user identifier.
- The own-session recheck uses the existing verified-phone helper, never relinks by phone and distinguishes recovery from unregistered.
- Isolated PostgreSQL rehearsal covered eligible, unregistered, restricted, pending/rejected, legacy phone, soft-deleted, duplicate-restricted, recovery, own-session permission and rollback/reinstall cases. The nine tests passed in the full suite.

### Approval-gated installation instructions

1. Obtain explicit owner approval for only the exact installation SQL.
2. Immediately before installation, confirm both signatures are still absent and preserve the attached files and hashes.
3. Execute only `001_login_eligibility.sql` once through the approved production migration workflow. Do not execute historical or unrelated staged SQL.
4. Verify both definitions, execute privileges and minimal responses with authorized test accounts; then run real registered/unregistered/restricted SMS and provider-log checks without changing worker records.
5. If rollback is required, review the live definitions and execute only `ROLLBACK.sql`. Its marker checks refuse to remove independently changed functions; it drops only these two additive functions. New clients then fail closed again, while older clients retain their previous post-OTP behavior.

### Remaining security boundary

The precheck intentionally reveals minimal registration/restriction status and is not claimed to be rate limited. The backend has no standard request-metadata rate-limiting primitive; an ad-hoc limit would need separate owner approval. Existing Supabase OTP limits still apply to SMS. A caller outside the app can still invoke Supabase's public `/auth/v1/otp` endpoint; blocking that requires a separately reviewed Auth hook/provider change. This does not grant worker registration or data access.

## Final automated results

| Check | Result |
| --- | --- |
| Complete frontend regression | **210 files / 1,957 tests passed** |
| Isolated login SQL install/rollback | **9/9 passed**, included above |
| TypeScript project check | `oj typecheck -b --noEmit` **passed** |
| Production Vite build | **Passed**; existing chunk-size/dynamic-import warnings only |
| Capacitor Android synchronization | **Passed** |
| Android permission/bundle verifier | **Passed** |
| Production/Android asset comparison | **109/109 files byte-identical**; only the two expected Cordova bridge extras |
| Eligibility contracts in Android bundle | Both RPC names present in the synchronized application bundle |
| Native JVM/Robolectric suite | **19 suites / 152 tests passed; 0 failures, 0 errors, 0 skipped** |
| Java/Android environment | Java 21 and temporary Android 36 SDK; Gradle build successful |

The four earlier native alarm-test failures remain resolved by the checkpoint's test-fixture corrections. No alarm source or behavior changed in this continuation.

## Modified files in this continuation

No application frontend, backend or native source logic changed. This continuation adds this final report, updates `roadmap.md`, and refreshes the generated `android/app/src/main/assets/public` bundle through the requested clean production build and Android sync. The application implementation remains that of checkpoint `a46b2efa`; its source-file list is in `REPORT.md`.

## Remaining blockers

1. Explicit approval and installation of only the attached additive SQL.
2. Post-install live registered, unregistered, restricted, legacy-format, recovery, resend and incorrect-OTP verification with authorized test numbers and real Supabase SMS/provider logs.
3. Physical Android cold/warm login, SMS Retriever autofill, resend, offline recovery, account switching and confirmation of zero duplicate account creation.
4. Release signing and current Google Play versionCode confirmation on the owner's signing environment.

No app publication, Mandatory Update activation, edge-function deployment, production migration, production-data change or real SMS occurred.
