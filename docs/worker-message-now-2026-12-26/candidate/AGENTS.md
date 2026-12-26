# SMS candidate architecture
- Keep this candidate OFF with no deployment entry or app import; Supabase remains the sole code/session authority. Why: provider, DLT and shared-project scope require approval.
- Inject the official Standard Webhooks verifier, an atomic durable receipt adapter and an explicitly supplied transport; in-memory receipts and fake transport are offline-test-only. Why: signed retries must not send duplicate SMS or touch production.
- Restrict the candidate to approved test numbers; never add automatic fallback or alter Auth settings, accounts, UI, booking OTP or other Worker features. Why: preparation approval does not authorize production SMS.
