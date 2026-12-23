# Worker App — RazorpayX compatibility and security fixes: completion report

Date: 23 December 2026. Baseline `6cf6fda8`; Admin snapshot read-only `01b62c96`.
Decision: **GO for controlled debug testing. NO-GO for production release or any financial activation.**

Nothing live was changed: no payouts, beneficiaries, database writes, migrations, function deployments, provider or UPI activation, Smart Payout 2.0 activation, or publication.

## 1. What was implemented

- Payout screens show the provider and transfer method the server confirms (Cashfree NEFT today, historical Cashfree IMPS, future RazorpayX IMPS, historical RazorpayX). A saved bank account never implies a provider. Unknown or conflicting provider answers are refused and the screen says status could not be checked.
- RazorpayX IMPS is recognised but never assumed active: without an explicit server "execution on", it shows as not sending.
- Payout dates, daily times and retry times appear only when the server says sending is on, the bank is ready, and nothing is held. Per-earning "expected date" lines were removed.
- Profile and Earnings totals now come from the earning ledger, so an earning whose transfer failed stays counted. An incomplete or interrupted read shows a dash instead of a partial total.
- Held and failed amounts are shown as part of pending, with a line saying not to add them.
- UTR is shown only for a confirmed paid bank transfer with a genuine bank reference; other references stay "Reference No.".
- Reversed transfers have their own status instead of appearing as failed.
- Bank badge reads "Ready for bank payouts" (was "Registered with Cashfree"); it still needs server-confirmed readiness and never claims ownership verification.
- After signup the app asks for Cashfree registration only when the server confirms a Cashfree bank route. If that check is unavailable it does not ask; Admin's own registration triggers remain responsible.
- English, Hindi and Telugu added for every new line. UPI hold message and speaker unchanged.
- Payout policy untouched: ten instant per day and daily 8 PM IST are displayed from the server, not calculated.

## 2. Changed files

App: `src/lib/payoutProvider.ts` (new), `workerEarnedTotals.ts` (new), `payoutV2Status.ts`, `payoutPhase.ts`, `payoutDisplay.ts`, `payoutInfoV1.ts`, `payoutTransferMethod.ts`, `payoutStatusExplain.ts`, `payoutHoldDisplay.ts`, `payoutRefresh.ts`, `hybridPayout.ts`, `hybridPayoutApi.ts`, `bankOnboarding.ts`, `bankSelfService.ts`, `bankDetailsExtraction.ts`, `workerProfileColumns.ts`; `src/hooks/useWorkerEarnedTotals.ts` (new); `src/pages/AccountDetails.tsx`, `Profile.tsx`; `src/components/bank/BankStatusBadge.tsx`; `src/components/payouts/TemporaryUpiHoldNotice.tsx`, `hybrid/{PayoutProgrammeSummary,EarningsHistorySection,PayoutHistorySection,HybridPayoutCards}.tsx`; `src/i18n/payoutV2Messages.ts`.
Functions (source only, not deployed): `supabase/functions/extract-bank-details/index.ts`, `create-worker-payout-account/index.ts`.
Tests: `providerCompatibility.test.ts` (new, 42 tests) and five updated suites.
Docs: this folder; `AGENTS.md`, `roadmap.md`.
Unchanged and hash-verified: 89 booking, OTP, heartbeat, native Android and Smart Payout files (`PRESERVED-SOURCE.json`).

## 3. Security issues

| Finding | Status |
|---|---|
| H4 legacy bank extraction accepts images before login and writes bank fields | Fixed in source: answers 410, reads nothing, writes nothing. **Not deployed** |
| H5 legacy payout-account endpoint creates provider objects | Fixed in source the same way. **Not deployed** |
| Old app helper could upload a bank image | Removed; helper now refuses |
| App could include provider IDs in a profile update | App now strips all Cashfree and RazorpayX IDs |
| Raw server or provider text shown as a bank failure reason | Unknown reasons now show a generic message |
| Bank form state after account switch | Form resets per account |
| H2 provider ID writes only observed on the server | Open — Admin |
| H3 stale RazorpayX fund account after bank edit | Open — Admin |
| C1 Cashfree cannot be made backup-only by settings | Open — Admin |

Both legacy endpoints still answer on the live backend (preflight 200 on 23 Dec; no processing request was sent, and no calls appear in the last 7 days of logs). The original sources are kept in this folder for reference only.

## 4. Shared backend dependencies

See `ADMIN-HANDOFF.md`. Admin must: enforce provider-ID write protection, bind destinations to the current bank version, approve retiring the two legacy endpoints, minimise beneficiary responses, and make routing provider-selective at every send path.

## 5. Updated payout contract

See `WORKER-CONTRACT.md`. Additive only: `razorpayx_imps` rail, optional `provider`, optional `execution_enabled`. Existing Cashfree replies work unchanged. This is a proposal; Admin has not confirmed it.

## 6. Screenshots

`Didi-Now-Worker-Provider-Compat-Screenshots-20261223.zip` — 18 images from synthetic, fully intercepted data: 2 before, 16 after (en/hi/te Payment Details and Earnings, Cashfree active, synthetic RazorpayX, UPI hold at phone width, Profile, bank editor, bank registering/failed/ready).

## 7. Cashfree compatibility

Passed: current NEFT reply, historical IMPS, counters, 8 PM schedule when sending is on, hidden schedule when off, paid needs a valid date, existing history and notifications. Browser check on the compiled app passed.

## 8. RazorpayX compatibility

Passed against synthetic replies only: IMPS rail and provider label, execution off by default, historical Cashfree payout keeps its own label beside a RazorpayX current route, no Cashfree registration request under a RazorpayX route. No live RazorpayX reader exists yet.

## 9. Regression results

- Full suite: 228 files, 2,652 tests passed.
- Native Android: 167 tests passed.
- Automatic build check: OK. Independent code review: clean.
- Browser, compiled app: 15 checks passed (three languages, both providers, UPI hold, Profile, bank editor, three bank states, restart, unknown provider).
- Covered by tests only, not by a browser or device: new registration, UPI-only signup, bank change during processing, duplicate requests, network interruption, reversed and unknown payouts, booking and notification flows.

## 10. Debug APK

`Didi-Now-Partner-10.0.12-112-provider-compat-DEBUG.apk` — package `app.didisnow.worker`, 10.0.12 (112), Android debug certificate, 56,797,383 bytes, SHA-256 `bbd3e339ae91644fc5965bd637fe3b828f56037e6867649dab27be0133a10c45`. All 114 web files match the final build. It talks to the production backend, so install it only on a dedicated test phone with an authorised test account. Version number unchanged from the previous debug build.

## 11. Physical Android testing

NOT RUN — no device. Full list in `ACCEPTANCE-CHECKLIST.md`.

## 12. Remaining blockers

1. Admin approval of the additive contract; today's live reader is Cashfree-only.
2. Server-side provider-ID protection and bank-destination versioning (H2, H3).
3. Deployment approval for the two retired endpoints.
4. Provider-selective routing with Cashfree as explicit backup only (C1).
5. Profile totals read every ledger page; a server summary with a revision would be safer and cheaper.
6. No signed-in real-account or physical-device check.
7. Lifetime-versus-daily instant allowance (H1) left as is, per instruction.

## 13. Production release checklist

In `ACCEPTANCE-CHECKLIST.md`, section "Separate production gates".
