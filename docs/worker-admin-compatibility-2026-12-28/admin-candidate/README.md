# Admin-owned integration handoff

Prepared only against exact Admin `76f90eb1`. Nothing in this directory is deployed or migration history.

- `onboarding-76f90eb1.ts` and `domain-76f90eb1.ts` are unchanged snapshots for offline tests. Keep Admin's existing canonical onboarding/domain implementations.
- `verification-with-readiness.ts` preserves that candidate's entire handler except the additive read-only `current` branch. Review/apply `../READINESS-ONLY.diff` in the existing Admin project only after approval. Keep the existing shared modules and deployment path.
- `006-readiness.sql` requires the isolated installation approval marker and canonical Admin `001_sessions`, `003_onboarding`, `004_mandatory_bank` dependencies. It changes no settings, data or provider operation controls. It checks Admin's privacy-certified own-pilot authorization and remaining single-payment creation allowance in addition to the existing own-draft and policy rules. It is not a new onboarding authorization or a general-worker activation.

Do not stack the superseded Worker mandatory-bank SQL proposal with Admin's canonical 004. Readiness is UPI-only: manual/scanned save + confirm + complete remain independent of it, but still require the operational authorized onboarding service and encryption configuration.

Installation, hosted trigger/privacy certification, merchant/device evidence and any APK remain approval-gated. This package does not approve a production pilot, payment, refund, beneficiary or payout.
