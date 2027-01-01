# Bank verification status coordination — 1 January 2027

Read-only production evidence: the single Worker RPD request has `credit_amount=0`, `provider_payment_status=SUCCESS`, `provider_payment_amount=0`, encrypted candidate retained, and underlying `state=confirmed`. The Worker bank row is `bank_details_verified=false`, `bank_verification_status=pending`, `approval_status=approved`, `is_available=false`.

The deployed `worker_rpd.view` correctly returns `verification_failed` and `payment_status=not_confirmed` for credit other than ₹1. Provider SUCCESS for account retrieval is not a successful ownership-payment result. The Worker app now reads that distinction, refuses confirmation/registration without payment success plus a verified timestamp, and does not offer a replacement link. Existing encrypted evidence is untouched.

Admin action: use the effective `worker_rpd.view` state and `admin_private.worker_current_bank_proven` rather than underlying request `confirmed` or account retrieval to show Bank Verified / Ready Now. `admin_worker_bank_evidence` currently returns the underlying request state; consumers must not equate it with ownership. Ensure the own-bank status reader and Admin display use the same current-bank proof, independently of Cashfree beneficiary registration. Preserve genuine independently verified alternative evidence where supported; never infer it from account fields. No Admin code or financial data was modified here.

Retry: the deployed contract still permits creation only in not_started with can_create=true. No retry action exists for a failed request; no Retry Verification button can safely be enabled. Admin must provide a session-bound safe-retry contract before the Worker app can offer replacement payments.

Availability: production fresh-worker trigger rejects ON with BANK_VERIFICATION_REQUIRED if bank_details_verified / bank_verified_at are missing; Worker handles that refusal. Admin approval is separately re-read at tap time. Older general bank gates remain OFF by historical policy and were not enabled globally.

Android: capacitor.config.ts bundles local dist and has no remote server URL. OTA_DELIVERY_ENABLED is false. Publishing web changes does not update installed APK assets. A signed Android release containing these changes is required; none was built in this task.

## Release verification

Published Worker source d2187a0a; uncached custom-domain marker matches. 182 affected tests in 16 files passed. Browser checks exercised the actual published app on 390×844 and 1280×1800 in en/hi/te with isolated responses: one bank card, failed payment, masked suffix, full IFSC and no payment writes. Local browser additionally exercised green ownership confirmation, pending state, secure editing and unticked consent with accessible full disclosures. Independent review found lost signup Continue navigation; it was restored and the regression passed. No production mutation, payment, provider change, worker reset or Android rebuild. Two pre-existing critical shared-data findings remain unresolved (flats and app_config); no security findings were ignored.
