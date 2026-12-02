# Revised Worker Payout V2 integration — 3 December 2026

## Completed source changes
- Existing Payment Details entry and bank form retained. Editing now follows the authenticated backend `can_edit` without an extra client-side verification lock; masked account viewing and empty account/confirmation inputs preserved.
- `bank_eligible` remains the eligibility authority. Eligible accounts show **Registered with Cashfree**, never a fabricated Verified status. Provider correction reasons override the status presentation and offer an edit action on Payment Details and payout-history failures.
- Existing bank submit RPC saves reviewed holder/account/confirmation/IFSC/bank name. Camera/gallery local OCR, leading zeroes, manual corrections, explicit save retry and existing backend auto-registration/recovery remain unchanged. No client-side recovery transfers, penny-drop or bank approval added.
- Payment Details refreshes payout execution state on open/focus/reconnect and periodically while open; OFF retains the pending-payment notice, ON shows actual server mode and expected schedule. UPI storage retained, execution accurately labelled disabled.
- Revised `totals`, `reason`, `next_daily_payout_at` aliases are accepted alongside deployed compatibility fields. Modes, counters, times and totals are never calculated by the app.
- FCM parsing accepts both `daily` and `daily_batch`, with optional INR currency. Native and JavaScript agree on Indian amount grouping. Existing native sole-display/dedup/tap handling remains unchanged; payout success also refreshes bank/V2 status queries.
- Signup without any backend-confirmed saved method goes to payment recovery, including absent bank-save confirmation; a saved bank or UPI permits continuation.
- Android release name **10.0.07**, candidate version code **107**, synchronized in Gradle and app configuration. Existing packaging preflight requires the confirmed highest uploaded Play code before building; 107 is not certified as unused.

## Deployed contract compatibility
Read-only database function inspection found `get_my_payout_history`, `get_my_earnings`, `get_my_payout_v2_breakdown(p_payout_id)` deployed. The newly documented `get_my_v2_*` aliases were absent. The app therefore retains the working deployed calls rather than creating or switching to nonexistent functions. The actual V2 status still supplies payout_mode, totals_inr, next_scheduled_payout_at, hold_reason and cashfree_execution_enabled.

## Verification
- 129 targeted Vitest tests passed across 10 files: bank permission/status parsing, provider correction/readback, local OCR/form retry, signup method confirmation, counters/history/breakdown compatibility, FCM routing/payloads and release-version consistency.
- 7 native payout rules tests passed with JDK 21/JUnit: instant/daily/daily_batch, omitted/lowercase INR currency, malformed input and Indian grouping. This is a JVM rule check, not a full Android application build.
- Browser fixtures drove the actual Payment Details screen: masked registered account → edit → failed save retaining inputs → retry → registering/masked readback; UPI preserved; registered-bank transfer correction opens edit; can_edit=false remains locked; execution OFF → ON shows daily 8 PM IST processing.
- English/Hindi/Telugu at 320, 393 and 412px had no horizontal overflow. Screenshots inspected, including Telugu edit and provider correction.
- Supervised preview compilation/build log reports build OK; no manual project build/typecheck was run because this environment performs compilation automatically. `git diff --check` passed.

## Remaining release/verification blockers
- Highest uploaded Play version code is unknown; candidate 107 must be confirmed or increased in both version files during Android packaging.
- No Android SDK/signing setup is available, and no production dist bundle is present here. Permission-bundle preflight correctly refuses packaging without it; no APK/AAB or native application compile was produced.
- User-managed Supabase auth refused a minted worker session. Live signed-in bank save/readback and real foreground/background FCM taps, phone camera/gallery and Android physical-device checks remain unverified. Browser tests used synthetic responses, not production data.
- Backend sending remains Admin-controlled; the contract reports its rollout off. Nothing was enabled, deployed, transferred or published by this task.
