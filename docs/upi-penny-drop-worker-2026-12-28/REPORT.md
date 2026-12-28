# Cashfree UPI Penny Drop — Worker App against Admin 454f887a

Worker base `9a804d4e`. Nothing deployed, no APK, no provider call, no transaction. Admin sources used are copied unchanged in `admin454-source/` (hashes in `ADMIN454-SHA256SUMS`).

## What the worker now sees (Step 2 of 3, after phone OTP)

1. **Scan UPI QR Code** — Camera or Gallery photo of a personal UPI QR. Only the UPI ID is read, on the phone. No link is opened and no payment is started. Shop QR codes, damaged codes and non-UPI codes fill nothing.
2. **Enter UPI ID** — typed UPI ID, checked as it is entered.
3. **Add Bank Account** — unchanged passbook scan / manual entry.

No "Skip". The verify button stays disabled until the server reports readiness, the UPI ID is valid and the worker ticks an unticked consent box; editing the UPI ID withdraws consent. Masked bank details (last four digits) are shown beside the registered name; a holder-name mismatch is flagged in red at once and cannot be confirmed. All new text exists in English, Hindi and Telugu.

## Exact contract used (`worker-upi-penny-drop`)

- `current`, `create {request_id, vpa, consent:true, consent_version:"cashfree-upd-consent-v1", consented_at}`, `status`, `confirm`. No worker ID, name, phone or provider detail is sent; identity comes from the login.
- `consented_at` is the real tick time; consent older than five minutes is refused locally and by Admin.
- An uncertain create is replayed only with the same request ID. Only that random ID is kept in session storage — never the UPI ID.
- Replies are accepted only when marked `cashfree_upi_penny_drop_sandbox`, `sandbox:true`, `sandbox_bank_not_registrable:true`. Anything else is treated as unavailable.

## Sandbox stays separate from genuine registration

- The UPI ID screen has no approval path: its result is never passed to registration completion and never becomes a manual candidate.
- Registration still needs a server-confirmed manual/passbook candidate (or a genuine confirmed ₹1 session). It cannot complete without bank details.
- Admin's `confirm` applies no bank and registers nobody; the integration check confirms only `upd_*` storage is touched.

## Mismatches found and how they are handled

| Requirement | Admin 454f887a | Result |
|---|---|---|
| Verify any worker's UPI ID | Accepts only the synthetic `success@upi` for one designated sandbox applicant | A genuine UPI ID is validated and sent only after consent; Admin refuses it before any provider call and the worker is routed to manual entry |
| Verified UPI bank completes registration | Deliberately not possible (sandbox, no completion bridge) | Worker blocks it too; needs a separately approved production contract |
| Provider status re-check | No provider GET; stored status only | "Result unknown — do not verify again"; manual entry remains available |

Manual/passbook (`save_manual` → `confirm_manual` → `complete`) and the ₹1 verification sources are byte-identical to Admin 81b11aed, so no change was needed there. The ₹1 UPI-app option remains reachable only where that separate service is switched on.

## Checks run (affected only)

- 16 files / 237 tests passed (`AFFECTED-TESTS.txt`), including 10 that run the unchanged Admin handler, domain and provider adapter with real local encryption and a synthetic in-memory provider.
- Running-app check at 1280 px and 360 px in English, Hindi and Telugu (`BROWSER-RESULTS.txt`): a real QR image decoded locally, shop QR refused, consent gate, masked details, name mismatch, sandbox cannot register, manual fallback completes the simulated registration; no backend, provider or UPI-link requests.
- Independent review: one high finding (₹1 verification unreachable from the new menu) fixed and covered by a test.
- The earlier full regression suite was not repeated.

## Remaining blockers

1. Admin installation of the onboarding and UPI Penny Drop packages, with its separate cost and transaction approval — Admin/owner.
2. A production UPI Penny Drop contract: genuine UPI IDs, a completion bridge for a verified bank, abuse limits and consent/retention review. Until then UPI ID verification cannot register anyone.
3. Cashfree confirmation of whether public-key signing is required on the account.
4. Legacy bank-privacy cutover (unchanged from the Phase 1 report).
5. Physical Android check of Camera/Gallery QR capture.
6. Worker build switch `VITE_CASHFREE_UPD_SANDBOX=approved_sandbox` is unset; without it both UPI options show "temporarily unavailable" and lead to manual entry.
