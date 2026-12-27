# Worker-only Message Central Message Now — preparation report

## Follow-up investigation — 27 December 2026

Decision: STOP implementation at the owner's DLT gate. The existing candidate remains OFF; no app, native, deployed function, Auth setting, account or financial record is changed. No SMS, recharge or live authentication test was performed. Earlier tests below are historical evidence, not new tests for this investigation.

Current official pages were fetched live and reviewed:

- [Message Now API](https://www.messagecentral.com/product/message-now/api): caller-supplied `message`, `type=SMS`, `flowType=SMS`, OTP message type, mandatory SMS `senderId`; paired `templateId`/`entityId` required unless the template is registered with Message Central. Omitting IDs under that exception is not evidence of exemption from DLT. Provider assistance is required to start sending after integration.
- [India compliance guide](https://www.messagecentral.com/sms-guideline/india), sections 3–4: domestic Message Now route requires DLT, PE registration, registered header/content template and PE-TM binding. Its international no-DLT recommendation explicitly names VerifyNow. No published account-specific confirmation was found that Message Now can deliver externally generated Supabase codes using that DLT-free route. Do not extrapolate VerifyNow's exemption.
- [Message Now India pricing](https://www.messagecentral.com/en-in/product/message-now/pricing-india): current calculator shows 10,000 SMS × ₹0.30 = ₹3,000, with USD billing and indicative INR. Static India values include USD 0.002381 and USD 0.00332 (30 paise INR). No setup/subscription fees are advertised. This does not establish the account's exact tax-inclusive price, segment charging or minimum monthly spend.
- [Shared wallet FAQ](https://www.messagecentral.com/en-in/product/verify-now/faqs): live fetch displayed smallest pack $33, 30-day validity and wallet shared with Message Now. Indian search-index copy displayed ₹2,999 including GST instead. Purchased validity-pack credits expire at pack end. Confirm the account checkout's actual INR minimum, validity and any trial-credit restrictions; do not report the differing localized statements as a confirmed account quote.
- [Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook): hook receives Supabase's generated code and replaces built-in sending, supporting custom-provider fallback while leaving Supabase as OTP/session authority. Keeping Twilio configured supports rollback after disabling/restoring the hook; it is not automatic runtime fallback while the hook is enabled. Same-code fallback requires explicit hook routing, definitive failure handling and shared-project compatibility verification; no fallback was added.

Account checks: current secret-name listing has no Message Central credentials, and current workspace connection listing has no Message Central connection. No account API request could confirm Message Now entitlement, replacement-token compatibility, the owner-reported ₹9.70 wallet, credit expiry or sender/template activation. Public shared-wallet documentation makes testing plausible only if that balance is eligible and unexpired and the approved route is enabled; it is not authorization or proof of a usable balance. No previously exposed credential was reused.

Required external evidence before this request can proceed: provider/account confirmation that Message Now accepts the exact externally generated six-digit code (including leading zeroes) on a compliant Indian route without the company's own DLT registration, Entity ID, sender registration or template approval; the provider-managed sender/template details; existing-account entitlement and credential contract; final per-segment price/tax/billing basis, minimum recharge, monthly obligation, credit validity and eligibility of ₹9.70 for a single test. If only domestic DLT delivery is offered, this integration stays stopped under the owner's instruction. Rotated credentials, a designated worker and an approved isolated test scope are still needed after that gate is cleared. No new project or identity system is proposed.

26 December 2026. Source base: `f9c6625f`. Status: OFF isolated candidate prepared; PRODUCTION NO-GO. User App migration completely held.

## 1. What is confirmed now

| Requested check | Verified result / blocker |
|---|---|
| Live Supabase SMS provider | **Twilio**, not Twilio Verify: live public `/auth/v1/settings` returned `sms_provider: "twilio"` |
| Phone authentication | Enabled; `phone_autoconfirm:false`, so phone verification is required; signup is enabled (`disable_signup:false`) |
| OTP length | Current Worker screen requires six digits; native Retriever expects six. Hosted configured length is not exposed in the public settings result and remains unconfirmed |
| OTP expiry / resend / limits | Hosted values are unconfirmed. Current Worker Resend UI is 30 seconds; it was left unchanged. No defaults are represented as live values |
| Sessions / refresh configuration | Supabase remains the identity/session authority; source unchanged. Hosted JWT expiry, reuse interval and session limits require private settings evidence |
| Existing Workers | Earlier fresh audit this conversation confirmed 51 undeleted Workers, all linked to existing confirmed-phone Supabase users and phone identities. No account/session writes were made |
| Other Auth users | Fresh query: **803 other phone Auth users**; 16 signed in within 30 days, three within seven days. They must not be assumed dormant or migrated accidentally |
| Message Now India / supplied code | Official API supports caller-supplied SMS `message`, country `91`, `type=SMS`, `flowType=SMS`, `messageType=OTP`. Candidate sends Supabase's exact six-digit string, not a new VerifyNow code |
| Our Message Central account | Not verified: no accessible Message Central connection or configured Message Central secrets found here; no account API request or SMS was made |
| Existing Customer ID / credentials reuse | Official Message Now uses the same documented token endpoint with Customer ID and Base64 password. Actual account entitlement/credential reuse must be confirmed by the account/provider; not guaranteed |
| Actual company pricing | Not verified; published calculator estimates below, with conflicting older page data. Written account quote needed |
| DLT / sender / template | Official Message Now requires sender ID; template/entity pair is required when the template is not registered with Message Central. TRAI sender guidance requires PE/header/content template for bulk OTP/service/transactional communication. Company registrations/route approvals are not verified |

## 2. Important shared-project restriction

Supabase Send SMS Hook replaces the project's SMS delivery globally. The authenticated hook body contains the user and generated OTP, not a trusted originating-app identity. Existing Worker IDs could identify some logins, but new Worker signup has no Worker row yet; client-editable metadata cannot safely scope it.

With 803 other phone Auth accounts (including recent sign-ins), turning on a global hook is not automatically a Worker-only change. Under the owner's restriction not to modify other apps, **production activation is blocked until the owner confirms the other phone-auth consumers and approves a safe scope/routing contract**. No lookup-by-phone, new identity system or untrusted metadata workaround was added.

The candidate is test-number-only and has no deployment entry. It must only be exercised in an approved isolated project. Installing it as the shared production hook would reject unlisted accounts and is prohibited.

## 3. What was prepared safely

- A staged hook handler outside live function folders and app imports; all account/pricing/DLT/scope gates default OFF.
- Official `standardwebhooks@1.0.0` verification of the untouched body and signature/timestamp before claims or provider use; Supabase `v1,whsec_` secret format supported.
- Strict Indian phone, canonical user ID and six-digit OTP validation; leading zeroes preserved.
- Message Now supplied-message transport: `type=SMS`, `messageType=OTP`; no VerifyNow validation, generated OTP, custom JWT or password-based identity bridge.
- Exact approved single-segment template (conservative ASCII) with optional static Android app hash. No template invention in production; tests use fictional values.
- Explicitly injected transport; no global network fallback, no real credential, no deployment entry.
- Atomic durable receipt interface. Confirmed accepted retries return empty success without another send; pending/unknown/rejected events never resend. Storage failures fail closed.
- Durable production receipt storage is NOT implemented yet. Tests use an in-memory fixture solely to exercise the required interface; it is not offered as production deduplication.
- Bounded token/send requests, redirects rejected, typed safe error responses; provider URLs/tokens/codes/errors are never logged.
- Same Supabase auth APIs, profile rules and session keys; Worker UI/native/live functions unchanged. One existing test file gains wrong/expired-code refusal coverage.
- Read-only settings collection helper, rollback and physical/SMS approval checklists.
- No automatic fallback. Twilio remains untouched as the original configuration/rollback option.

## 4. Published pricing — not our account quote

Source: [Message Now India pricing page](https://www.messagecentral.com/en-in/product/message-now/pricing-india), fetched live on 26 December 2026.

The active calculator script uses India **USD 0.00332 per SMS segment**, with an indicative display conversion that yields **₹0.30**. It says billing is USD and INR is indicative. The page also contains an older static India row at **USD 0.002381**, and FAQ copy advertising a start around USD 0.0023. These conflicting values are precisely why we need a written Message Now transactional-OTP quote; we cannot call one of them the contracted price.

| Single-segment SMS volume | Active-calculator USD estimate | Its indicative INR display | Older static-row USD amount (NOT quoted) |
|---:|---:|---:|---:|
| 1,000 | $3.32 | ₹300 | $2.381 |
| 10,000 | $33.20 | ₹3,000 | $23.81 |
| 50,000 | $166.00 | ₹15,000 | $119.05 |

These are published arithmetic estimates, not tier quotes, discounts, invoices or confirmed company costs. Confirm taxes/GST, currency, conversion, per-send versus delivered charging, failed/unknown-send charges, route/operator fees, PE/template onboarding charges and minimum top-up. A long or Unicode SMS can cost multiple segments; the approved template must fit one segment. No savings percentage is claimed without current Twilio billable-volume/rate evidence.

## 5. DLT requirements and account setup

[TRAI's official Advice to Senders](https://trai.gov.in/advice-to-senders) explicitly includes OTP, transactional and service messages: PE registration, assigned header, registered content template, and PE/header/content IDs sent with messages; consent requirements apply where relevant.

[Message Now API](https://www.messagecentral.com/product/message-now/api) documents a required sender ID and paired `templateId`/`entityId` when the template is not registered with Message Central. The candidate conservatively requires both IDs until the provider establishes an approved alternative. VerifyNow marketing about no separate DLT must not be applied to this supplied-code Message Now integration.

Need provider/account confirmation of:

1. Message Now transactional/OTP SMS entitlement for the existing company account and Customer ID.
2. Exact-code behavior: the supplied `message` is delivered without substituting a provider-generated code.
3. Registered PE/entity, sender/header, template and telemarketer-chain requirements for the selected Indian route; whether existing company registrations can be reused or registration is required.
4. Whether a provider-managed route can legitimately cover any setup requirement; do not assume an exemption.
5. Template approval including exact Android SMS Retriever text/app hash and six-digit variable; correct message category for app-login OTP (not marketing).
6. Account credential reuse, actual quote at all three volumes and token/service response compatibility.

## 6. Exactly what is needed from the owner

### Evidence to unblock preparation

- Redacted screenshots or the safe helper's output from external Supabase **Authentication → Providers → Phone**, Auth rate limits, sessions/security and Send SMS Hook settings. Include OTP length/expiry/max frequency, project SMS cap, OTP/verify limits, CAPTCHA, JWT/session/refresh settings and hook ON/OFF state. Hide credentials, tokens, account SID values and signed URLs.
- Message Central account screenshot showing **Message Now** enabled and its SMS API guide. No password/API token in chat.
- Written provider confirmation covering the six DLT/compatibility points above, plus the three-volume quote, billing basis and charges.
- Existing company PE/entity, sender and approved template records (non-secret identifiers are okay), or confirmation that they have not been registered.
- Identify the other shared Supabase phone-login consumers and approve the scope strategy before any shared hook installation.
- Actual installed Worker version/build/signing lineage, oldest supported APK and a dedicated test phone/owner-controlled number.

### Credentials needed later, after those gates are cleared

Store in the approved isolated backend's Secrets, not chat/front-end/.env files:

- `MESSAGE_CENTRAL_CUSTOMER_ID` and `MESSAGE_CENTRAL_PASSWORD` (or the actual credential the provider documents for that account).
- `MESSAGE_CENTRAL_SENDER_ID`, `MESSAGE_CENTRAL_TEMPLATE_ID`, `MESSAGE_CENTRAL_ENTITY_ID` and approved SMS text. Identifiers/text are configuration, not an excuse to expose the password.
- `SEND_SMS_HOOK_SECRET` from the isolated Supabase Auth hook setup; do not create or change a production hook to obtain it now.
- Existing Twilio credentials stay untouched in their current secure configuration. No new Twilio credential/fallback integration is required for this offline package.

No Message Central account access is available here. The existing workspace Twilio connection does not expose hosted Supabase SMS configuration. The full Auth settings API needs `auth_config_read` management permission; none is configured here. The owner-run `tools/read-auth-config.py` prints only safe fields, never the raw provider-secret response. Prefer redacted settings evidence; do not paste a management token in chat.

## 7. Tests and verification

- Initial focused run: **99 tests passed across eight files**, including 42 new signed-hook/transport tests and existing login/revalidation/native identity/session/registration checks.
- Final code-focused run after two new refusal checks: **56 passed across two files** (42 hook + 14 sign-in revalidation tests).
- Full Worker regression: **2,729 tests passed across 232 suites**, duration 229.37 seconds.
- Standalone preparation package: **42 tests passed independently** after installing only its own test dependencies.
- Independent security review: clean, zero Critical/High findings.
- Latest platform compilation entries after code changes: build OK.
- Original baseline: 1,159 files under Worker `src`, native `android` and live `supabase`. All 1,158 application/native/function/other baseline files unchanged; only `src/lib/__tests__/otpLoginRevalidation.test.tsx` is augmented with two tests. New candidate code is under docs; new suite is test-only.
- No live Message Central token call/send, real OTP verification, end-to-end staging Auth, physical Android or native JVM suite was run. Current sandbox has no Java/ADB toolchain. Mocked receipt tests are not a durable-store certification, and mocked provider acceptance is not SMS delivery.

Coverage: authentic/tampered/expired/future/multiple signatures; OFF/approval/test-phone gates; same six-digit code with leading zeroes; method/body bounds; concurrent/replayed hook; receipt failures; definite rejection/unknown outcomes; HTTP 200 incomplete/nested errors; no automatic fallback; exact SMS mode/country/template; token failure; wrong/expired Supabase code remains refused; existing eligibility/suspension/recovery, signup contract, duplicate validation, session/background freshness and full existing Worker regression.

Supabase still owns actual OTP expiry/attempt limits. No hook-local replacement validation or bespoke rate-limiter was added. Hosted settings and staging behavior must verify those real guarantees.

## 8. APK update assessment

The Worker calls `signInWithOtp` and `verifyOtp(type:'sms')`, and Supabase remains the code and session authority. A delivery-only hook therefore **does not intrinsically need a new Android APK**. Current Worker UI/session/native source is byte-identical. No APK was rebuilt because no runtime source changed.

This is a compatibility assessment, not confirmation of every installed build. Owner must supply the actual installed and oldest-supported APK; test manual entry, SMS Retriever with the correct signing-specific app hash, background token refresh and existing session continuity. The 30-second Resend UI remains unchanged; any stricter hosted cooldown still returns an Auth refusal and is not weakened by the hook.

Current app connection guard pins the main Supabase host. Isolated physical end-to-end testing requires either a disposable test build with a test-only connection adjustment, or explicit approval for a limited production test. Neither is done now. No User/IOS migration or release is included.

## 9. Remaining steps and approvals

1. Owner supplies safe Auth/Message Central/DLT/pricing evidence and decides shared-project scope.
2. Confirm account-specific Message Now contract and credentials; update the isolated candidate only for verified requirements.
3. Implement/test durable atomic receipt storage and add deployment wiring **only in the approved isolated environment**. Measure total signed-hook execution inside Supabase's documented five-second window.
4. Owner separately approves isolated deployment and designated test-number SMS (number, count and spend cap). Then run actual send/manual code/Supabase verification/expiry/resend/replay/rollback tests without production account, booking, bank or payout changes.
5. Owner separately approves dedicated physical Android tests and oldest-installed-build acceptance.
6. Re-run regressions and produce a final account-specific GO/NO-GO result. User App remains held until Worker migration succeeds.
7. Separate production activation/configuration approval is required. Do not attach the disabled test-number-only candidate to the shared live hook.
8. Rollback restores the exact prior hook state and Twilio configuration; changing `sms_provider` alone while a custom hook remains ON is insufficient. No identity/token rotation or account recreation.

## Official references

- [Supabase Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook) — generated OTP, custom transport and empty-success response.
- [Supabase Auth Hooks](https://supabase.com/docs/guides/auth/auth-hooks) — Standard Webhooks signature model and five-second HTTP window.
- [Read Auth service config](https://supabase.com/docs/reference/api/v1-get-auth-service-config) — private safe-settings evidence requires appropriate management read permission.
- [Message Now SMS API](https://www.messagecentral.com/product/message-now/api) — caller-supplied SMS transport, sender/template/entity.
- [Message Now India pricing](https://www.messagecentral.com/en-in/product/message-now/pricing-india) — current calculator and conflicting static price data.
- [TRAI Advice to Senders](https://trai.gov.in/advice-to-senders) — PE/header/template rules including OTP/service messages.

No production settings/data/accounts, User/Admin code, real SMS, booking functionality, earnings, scores, bank/payouts, notifications, deployment or publication were changed.
