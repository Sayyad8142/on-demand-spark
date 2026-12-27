# Signup bank experience correction

## Completed

Step 2 chooses one screen at a time. UPI opens a dedicated guarded verification screen; scan opens existing local scanner plus editable fields; manual opens fields without scanner. Active signup UPI-ID input and submission are removed; historical UPI records and Payment Details remain unchanged. Verify Later clears draft bank data and advances to Step 3 without bank prerequisites.

Isolated preview: `http://localhost:8080/?bank-signup-review=1` (also available on the editor preview host; not published/custom domains). The existing offline bank-review build mode uses the same screen. Mock PhonePe/Google Pay/Paytm/BHIM/Other actions are explicitly simulated. Consent enables creation; simulated app return checks session status; intended-account confirmation is separately required; only applied state populates the approved masked summary. A lost response never creates another payment automatically. All new text has English/Hindi/Telugu resources.

## Verification

262 tests passed in 12 focused suites: shared signup choices, actual signup navigation and scanning, bank contracts/transport/forms, OTP, Accept, cancellation and update safety. Browser checks passed UPI consent/payment/status/confirmation/summary, independent manual submission, scanner access, Verify Later and Hindi/Telugu screens. Existing scanner OCR remains covered by mocked local-recognition tests, not a new physical-camera certification. Screenshots use synthetic names/banks/values only.

## Remaining

Real pre-registration bank verification is blocked by the absent Admin-owned authenticated onboarding contract. See ADMIN-ONBOARDING-HANDOFF.md. No real payment, refund, provider activation, bank/payout policy change, production modification or deployment occurred. No new APK requested/generated in this correction; the previously supplied APK does not contain these source edits.
