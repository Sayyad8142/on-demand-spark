# Cashfree direct bank management

## Completed — source only, not published

- Profile always offers Payment Details, including registered accounts.
- Existing masked bank details precede an explicit Edit Bank Account Details action. Allowed accounts can edit holder, account, matching confirmation, IFSC and bank name.
- Editing prefills only name, IFSC and bank name; neither account input is populated from a mask.
- Camera/gallery reuse the existing local OCR. New scans replace untouched old fields but preserve manual edits; account changes still clear confirmation.
- The existing authenticated `submit_my_bank_details` remains the only bank writer. Failed saves retain input for retry; successful saves refresh own bank and payout status. No unified bank save, new server functions, transfers or provider calls.
- Four labels: Not Added, Registering, Ready for Payouts, Correction Required. Ready requires `get_my_payout_v2_status.bank_eligible=true`; registration and legacy verification alone are insufficient. Eligibility read failure is conservative.
- Registration errors and provider-review requirements come from the bank reader. No added penny-drop, ₹1 transfer or routine Admin approval.
- English, Hindi and Telugu bank actions/statuses. UPI saving, payout history/counters/notifications and booking/OTP code remain unchanged.

## Current backend evidence — read-only

The deployed `admin_private.worker_bank_status_core` now returns `can_edit=true` for registered, unverified accounts and rejected details. The deployed bank writer accepts such edits, resets pending state and uses the existing registration path. It still rejects verified accounts with `verified_account_locked`, and respects `can_edit=false` protections. The app cannot bypass those locks. The attached earlier V2 export describes older permissions; a revised contract has been requested for any wider editing requirement.

## Verification

- Targeted bank/OCR/eligibility, payout V2, payout-notification and booking-bank-gate regressions passed (final counts recorded in the completion message).
- Actual Payment Details component in an isolated browser with synthetic RPC receipts: masked view, edit, failed-save input retention, retry, saved masked readback, readiness reset and unchanged UPI.
- Phone-width checks at 320, 393 and 412 px in English, Hindi and Telugu: no horizontal overflow; screenshots inspected.
- Preview compilation checked through the supervised build log; no manual build/typecheck run because the workspace runs compilation automatically.

## Not verified / blockers

- Signed-in real-worker bank submission/readback: `lovable auth-session --self` refuses this externally managed Supabase project. Synthetic receipts are not live verification.
- Physical Android camera/gallery and native OCR: no phone available; existing OCR regression tests passed.
- Editing verified/protected accounts: current Admin writer/status contract still locks them. Updated Admin contract/deployment is needed if they must become editable; no duplicate backend or permission bypass was added.

No publishing, deployment, production-data changes or payout initiation.