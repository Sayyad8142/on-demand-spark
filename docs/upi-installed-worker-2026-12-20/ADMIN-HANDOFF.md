# Worker App — authoritative installed temporary collection handoff

Admin approved candidate `947f9a93` is installed on 20 December 2026. This handoff coordinates the existing RPCs; it creates no financial API, contract version or payout architecture. Latest Worker snapshot inspected: `a50d4a86` (ordinary `bankOnboarding.ts` still sends `p_upi_id: null`; isolated hold UI is not live signup). This chat cannot write or publish the Worker project; apply this handoff there.

## 1. Authoritative permission before registration

Call the existing `get_worker_payout_onboarding_config()` with no parameters. It is now callable before login and after OTP verification even when no worker row exists. Exact current response:

```json
{"collect_worker_upi":true,"bank_required":false,"execution_enabled":false,"message":"RazorpayX service renewal pending"}
```

Accept only explicit boolean permission. On error/missing/unknown values, do not promise UPI storage; ordinary signup may still continue without payment details. Never interpret collection as verification, payout eligibility, financial feature activation or permission to transfer. No auth/worker key/expiry is returned: re-fetch after OTP, before submission, and on account change; do not persist or treat the public result as a session credential. The authenticated registration/save endpoints enforce identity and current permission at write time. Do not assume the existing-worker Smart financial RPC authorizes pre-registration.

## 2. Exact unchanged registration RPC

After genuine OTP phone verification, call `register_worker_v2` with the same session and these named parameters:

```ts
{
  p_full_name: fullName.trim(),
  p_phone: verifiedPhoneE164, // +91 and the exact verified session phone
  p_account_holder: bank ? bank.holder.trim() : null,
  p_account_number: bank ? bank.account.trim() : null,
  p_confirm_account_number: bank ? bank.confirmation.trim() : null,
  p_ifsc: bank ? bank.ifsc.trim().toUpperCase() : null,
  p_bank_name: bank ? bank.bankName.trim() : null,
  p_service_types: services, // existing allowed services; no deprecated cook
  p_community: community, // existing selection; server populates communities array
  p_upi_id: collectionPermitted ? (upiId.trim().toLowerCase() || null) : null
}
```

UPI-only input has all five bank fields NULL. Empty UPI is skip, not a registration failure. Nonempty syntax: `^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$`; server normalization/validation remains authoritative. Keep payment data in memory only and clear it on logout, account switch, consumed signup or refresh; ask again rather than silently discarding entered details. Do not log raw identifiers. Keep the existing bank validation, OTP, approval and availability handling.

Unchanged success fields: `ok`, `worker_id`, `approval_status` (pending_approval), `bank_details_provided`, `payout_readiness`. Existing errors include verified_phone_mismatch, invalid_phone, name_required, bank validation errors, service_required, community_required, phone_already_registered and login_already_linked. Invalid UPI raises invalid_upi_id; an OFF collection trigger may reject with upi_collection_disabled. An OK registration is **not explicit UPI-save confirmation**. The registration function can ignore UPI if collection changes to OFF before its insert; therefore use step 3 before displaying saved UPI.

## 3. Explicit UPI confirmation, no silent loss

After OK registration with a nonempty requested UPI ID (and for an existing worker edit), call existing `save_my_payout_upi({p_upi_id: normalizedUpiId})` using the same authenticated session. It verifies exact unique `workers.user_id = auth.uid()::text`, writes only that worker's normalized UPI and appends masked presence evidence. It does not verify the provider address or transfer money.

Exact successful response:

```json
{"ok":true,"upi_saved":true,"execution_enabled":false,"message":"RazorpayX service renewal pending"}
```

Require `ok===true && upi_saved===true && execution_enabled===false` before showing “UPI ID saved”. For an intentional clear (`p_upi_id:null`) success instead has `upi_saved:false`; do not call clear merely because navigation lost the in-memory value. No raw UPI ID is returned.

Surface failed save/unknown response as “Registration completed, but UPI ID was not confirmed. Please try saving it again.” Do not roll back successful registration, disable work, create a duplicate signup or display a false UPI success. Preserve current session/account boundaries and offer retry from Payment Details. A renewed/changed subscription cannot release earnings.

Expected refusal codes/messages: not_a_worker, worker_identity_not_unique, upi_collection_disabled, invalid_upi_id, upi_destination_in_use; QR changes remain unavailable. Reserved/uncertain original destinations cannot be replaced. The combined old save path delegates to the same private writer, but use the explicit UPI response when confirmation is required. Do not bypass refusal through direct workers-table updates.

## 4. Temporary hold and existing financial readers

Server records legitimate new earnings normally using the existing earning recorder. Canonical no-bank/UPI reassessment keeps unpaid earnings `held` and uses the existing `payment_details_required` hold reason; the explanatory payout text is exactly “RazorpayX service renewal pending”. It does not mark them paid/failed or deduct earnings.

Suggested visible explanation: “RazorpayX service renewal pending. You can continue working. Unpaid earnings remain recorded without deduction. Eligible bank details can use the existing Cashfree process.” Use existing localization handling for English/Hindi/Telugu, not invented amounts, success or processing times. New workers still need normal Admin approval; collection does not auto-approve or switch availability ON.

Use the existing authorized earnings/payment readers unchanged. Do not synthesize smart-payout-worker-v2 responses from this permission, force its feature flag ON, rewrite frozen fixtures or activate the three-stage plan to show a temporary message. Where the authentic frozen Smart response is available and already authorizes its UI, preserve its existing execution_not_authorized semantics and exact real pending/held amounts. A generic collection-only notice can be independent of that inactive UI; the permission reader supplies no balances or settlement promise. Processing, uncertain, paid and returned states retain their meanings; no future processing countdown for a held UPI obligation.

Bank-eligible workers retain current automatic Cashfree NEFT with ten existing instant entitlements and 20:00 IST daily settlement, not the inactive Smart daily-from-first-booking proposal. Eligible safely unsent earnings use the existing canonical process after bank eligibility; claimed/processing/uncertain/paid originals are never recreated or silently rerouted. ₹911 owner-settled and ₹7,681 historical unresolved stay outside new ordinary UPI holds.

## 5. Worker acceptance still required

Test actual signup with optional/valid/invalid/empty UPI; collection OFF/unavailable/stale permission; exact success vs failed post-registration confirmation; verified phone/login isolation; no worker row before OTP; approval/normal availability/booking completion; bank-only and bank+UPI unchanged; uncertain-destination refusal; logout/account switching/refresh cleanup; current financial-contract regressions. Do not initiate a test payout, beneficiary call, notification, hold release or Smart activation to demonstrate acceptance.

Admin side has passed live public permission/anonymous denials, transaction-local database-role Admin/non-Admin/unlinked-account checks, and 64 disconnected financial/permission tests. Genuine Worker sessions/registration/completion have not been exercised by this Admin chat; report them separately after Worker adoption. No secrets, passwords or account tokens are needed in chat.
