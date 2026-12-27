# Admin handoff — mandatory signup bank candidate (not installed)

Source reviewed: Admin 06eefe4e, reverse-penny-drop 003 onboarding contract inherited from 43d991d5. The existing contract permits null-session completion and explicitly does not accept manual details for a draft. This candidate is an additive proposal, not a claim about a deployed endpoint.

## Required order
1. Open the existing Admin project; use a separate approved private staging target, not production. Use synthetic authenticated applicants, no live provider credentials, no dispatch/FCM/cron and both Cashfree/RazorpayX registration/execution switches OFF.
2. Save the existing 003 completion function and register_worker_v2 definition, grants and hashes. Inspect all worker INSERT/UPDATE triggers; confirm no provider/beneficiary effects run for a draft or reviewed manual bank update.
3. Apply the reviewed baseline dependencies in staging. Set session-only `didi.approved_isolated_staging = mandatory-bank-v1`; apply 004-mandatory-bank.sql and 005-legacy-signup-guard.sql. Never execute these files in production from this Worker project.
4. Use the candidate worker-bank-onboarding index with the unchanged Admin ../_shared files. Keep RPD_ONBOARDING=isolated and the existing production-host refusal. Deploy only after separate approval in the Admin project.
5. Configure the Worker staging target with VITE_BANK_VERIFICATION_STAGING=approved and the authorized private staging URL/publishable key. No replacement credentials or provider connector is required.
6. Rehearse the complete hosted trigger chain and account/phone ownership, invalid/null details, independent UPI candidate approval, provider-disabled refusal, repeated completion and rollback before considering release.

## Additive API
`validate_bank` accepts bank_details: holder, account, confirmation, ifsc, bankName. All are strings. It verifies the caller's confirmed Indian phone and own draft, validates formats, stores nothing and returns only `{ok:true, bank_details_valid:true, contract:"mandatory-bank-v1"}`. This is formatting validation, NOT bank ownership verification.

`complete` retains service_types, community and session_id. Supply either a confirmed session_id or bank_details, never both and never neither. The same SQL transaction completes the own draft and applies the canonical bank columns. Provider registration remains OFF. Existing UPI verification still decrypts and checks only server-owned candidates. No raw account numbers are echoed.

The legacy public register_worker_v2 wrapper validates mandatory bank input before the unchanged identity/approval registration implementation. The previous implementation moves into an inaccessible private schema; no caller can bypass the wrapper. This candidate intentionally leaves historical accounts untouched.

## Containment / rollback
Keep the feature OFF and preserve draft workers, verification sessions and bank evidence. Restore the saved endpoint and SQL definitions/grants only under Admin review; remove the new public wrapper before moving the saved legacy function back. Do not delete financial history. Old null-session completion allows bankless signup again, so do not describe rollback as enforcing the new rule.

## Remaining external evidence
Private hosted Admin access and all-trigger compatibility are not available here. Physical Camera/Gallery, OCR accuracy on actual passbooks/cheques, installed UPI apps, app resume and real QR/verification require approved devices/staging; no live verification payment is authorized.

## Physical test checklist (no production payments)
- Use a private synthetic applicant and an approved staging APK; verify existing accounts remain the same IDs.
- Camera: scan a clear passbook and cheque locally; Gallery: choose the same documents. Check each readable field, leading zeros, both account fields, missing digits and rescan/manual-edit protection.
- Edit the original account after typing confirmation: confirmation must stay unchanged, a mismatch appears immediately and Save & Continue disables.
- Copy/paste confirmation, Copy from above, show/hide, invalid IFSC, failed directory lookup and manual correction.
- Network loss during validation and completion: keep entered values, no Step 3 before validation, no completion before atomic confirmation. Retry the same input; verify exactly one worker.
- UPI: never debit a real bank account without separate approval. In synthetic staging verify consent, provider-returned supported intents or QR, app resume and server status. Pending/failed/review/unknown never advance; no automatic second verification payment.
- Confirm existing worker Home/ON, acceptance, cancellation, Start/End OTP and earnings remain unchanged. This checklist is pending physical evidence, not completed verification.

## Validation limits
Manual matching and format checks do not certify a bank account, holder or supported payout instrument. IFSC directory information is advisory metadata; manual correction remains possible when the directory is unavailable. Existing independent Admin verification/approval/readiness must remain authoritative before eligible payouts; this candidate does not mark a manual bank verified or enable a beneficiary.
