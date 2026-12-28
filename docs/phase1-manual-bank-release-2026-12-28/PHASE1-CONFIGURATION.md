# Phase 1 configuration — prepared, not applied

Worker release opt-in, only after installation/security approval:
- `VITE_MANUAL_BANK_ONBOARDING=approved`
- `VITE_SUPABASE_URL`: retain the current Didi Now6 backend origin.
- Retain the existing publishable client key; never replace it with a privileged key.
- `VITE_BANK_VERIFICATION_STAGING`: empty/OFF. The explicit manual opt-in also blocks the RPD transport if a conflicting flag is supplied.

Admin, using the existing backend and currently supported narrow pilot policy:
- `RPD_ONBOARDING=controlled_pilot`; despite its legacy name, this enables authenticated *onboarding*, not RPD payment execution.
- `RPD_ONBOARDING_ACTOR_ID`: authorized administrator privately resolves the designated OTP-authenticated applicant. Never supply a client-selected worker ID.
- `RPD_EXECUTION`: OFF; never `approved`.
- `rpd_private.settings.enabled=false`, `bank_apply_enabled=false`.
- Keep creation/payment controls OFF. No open/burned claims are reset.
- Manual candidates require existing app-owned `RPD_BANK_ENCRYPTION_KEY_V1` and `RPD_BANK_FINGERPRINT_KEY` through secure server configuration. These are encryption/HMAC material, not Razorpay credentials. Preserve every historical key version.
- Existing backend service credentials remain server-only; change none.
- Manual onboarding requires its own enabled, privacy-certified, exact-actor `onboarding_private.controls` policy only after approval. Current Admin source remains single-actor; this package does not expand it to all applicants.

Not Phase 1 prerequisites: Razorpay merchant activation, Razorpay API keys, source account, UPI intent window, RPD webhook configuration, genuine ₹1, or refund testing. Do not configure/activate those merely for manual registration.

Do not apply global Cashfree suspension or a provider-routing migration as an onboarding shortcut. Preserve existing workers' payout operations. New-draft/pending-worker registration side effects must be contained narrowly across triggers and every direct/retry/recovery path before installation approval.
