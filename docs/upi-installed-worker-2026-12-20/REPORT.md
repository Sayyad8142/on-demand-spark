# Actual Worker App — UPI registration and temporary payout hold

20 December 2026. Admin candidate `947f9a93`, installation evidence `01b62c96`, Worker base `a50d4a86`.

## What changed in the real app

- Signup step 2 offers an optional UPI ID above the passbook scanner and manual bank fields. UPI only, bank only, bank plus UPI and Skip for now all work.
- Collection permission comes from `get_worker_payout_onboarding_config()`: read on the signup screen, again before sending the OTP, again after OTP when a UPI ID was entered, and once more immediately before each write. Reads are time-limited; a missing or unknown answer never authorizes UPI and never delays ordinary login, bank-only signup or Skip.
- `register_worker_v2` now sends the entered, normalized UPI ID (`p_upi_id`) instead of always null; all bank fields stay null for UPI-only signup.
- After a successful registration with a UPI ID, the app calls `save_my_payout_upi` in the same session. "UPI ID saved" appears only for `ok: true, upi_saved: true, execution_enabled: false`, and always with "This is not provider verification".
- If confirmation fails, registration stands, work access is unchanged and the worker lands on Payment Details, where only the UPI save is retried. No second registration is possible from that flow.
- Entered bank and UPI values live in memory only, tied to the phone number that received the OTP. They are cleared on logout, account change and a consumed signup. After a page refresh the worker is asked to enter them again instead of being registered without them.
- Earnings and Payment Details show the temporary-hold card for workers with no bank account whose earnings are held: the exact owner message, the server's pending and held amounts, Update Bank Details and a tap-only speaker in English, Hindi and Telugu. No next-payout time is shown for these workers.
- Speaker guidance stops on a second tap, navigation, backgrounding, account or language change, booking alerts and active work.
- Version raised to 10.0.12 (112).

## What did not change

Booking acceptance, completion, OTP, notifications, dispatch, Cashfree eligibility, ten instant entitlements, the 8 PM IST daily settlement, bank registration rules and the Smart Payout 2.0 preview contract code are untouched (see `PRESERVED-SOURCE.json`). No Edge Function, migration or native Android source changed apart from the version numbers. The app never calls the Smart Payout RPC, a transfer endpoint or a hold release.

## Results

| Check | Result |
| --- | --- |
| Full regression suite | 227 files / 2,610 tests passed |
| New UPI contract, retry and voice tests | 78 tests passed (inside the total) |
| Web builds | Real app and separate preview both build |
| Compiled browser acceptance (synthetic intercepted APIs) | Passed: UPI-only signup, failed confirmation and save-only retry, en/hi/te hold card with amounts and no countdown, bank navigation, alert stops speech, Cashfree card unchanged, collection OFF and unavailable, failed status read |
| Installed backend (read-only) | Public permission answer matches the handoff exactly; all eight function fingerprints match; anonymous callers cannot register or save; UPI live OFF, RazorpayX OFF, owner hold ON |
| Independent code review | Two findings, both fixed (login no longer waits on UPI permission; success icon only for paid) |

## Two things found and fixed while testing

1. The registration call had lost its connection to the database client, so a real signup would have failed. Fixed and covered by a test.
2. The sandbox had mismatched library versions that broke the preview; restored to the locked versions. No project file changed for this.

## Not done / not verified

- No genuine signup, booking, bank upgrade, payment, beneficiary registration or notification was created. Authenticated screens were exercised with synthetic intercepted answers only.
- Physical Android acceptance: NOT RUN (no device).
- The APK is debug-signed. A release-signed build needs the owner's signing key, and the highest version code already uploaded to Google Play is unknown here.
- Admin's hold card is still unpublished on the Admin side (their report).

## GO / NO-GO

GO for source review and controlled testing of the debug APK on a dedicated phone. NO-GO for Google Play, UPI execution, held-earnings release and Smart Payout 2.0 activation until separately approved.
