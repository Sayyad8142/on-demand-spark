# Admin-owned security and provider migration handoff

The owner approved Worker development/offline testing, not live changes. Read-only Admin snapshot `01b62c96`; current Worker baseline `6cf6fda8`. Do not deploy, migrate, create beneficiaries, send/retry/release funds, disable Cashfree, activate RazorpayX/UPI/Smart or publish without separate owner authorization.

## Required canonical security fixes before financial activation

1. Enforce worker denial of RazorpayX Contact/bank/VPA/generic Fund Account ID writes in DB grants and always-enforced guard, not observe-only protection. Also protect bank, provider verification and payout readiness. Worker sanitizer now drops all provider IDs, but that does not replace server protection. Preserve authorized Admin writers.
2. Version-bind current bank destination to account hash+IFSC, provider Contact, Fund Account and active/verified mapping. A changed bank submission atomically retires current mapping for future unsent obligations. Cached RazorpayX IDs must not be reused without exact provider GET/current-bank/contact validation. Never rewrite an already claimed/submitted/uncertain/processed payment destination or reroute it. Original attempts, claims and paid history remain immutable.
3. Canonical secure submission derives worker from verified session, preserves existing input/confirmation/edit locks, performs atomic validation and idempotent bank-version update. Local OCR is suggestions only, never a direct bank writer or provider verifier. Existing bank details are reusable; no forced re-registration/work gate.
4. Worker legacy `extract-bank-details` and `create-worker-payout-account` source now returns HTTP 410 without parsing documents, service keys, DB writes or provider calls. OPTIONS preflight returned 200 on both hosted names on 23 Dec; this proves reachability only, not deployed code parity. No processing POST was attempted. Obtain hosted backup/fingerprint, review older installed clients and separately approve deployment of the retirement handlers. Preserve local OCR and current registration/UPI/bank RPCs. Do not restore the unsafe originals in this folder to production.
5. Inspect canonical `create-cashfree-beneficiary` responses/logs: return minimal worker outcomes, do not disclose raw provider response/address/email. Worker `force_repair` must be refused; session identity comes before service credentials. Current Worker call sends false and ignores raw responses, but server minimization remains pending.

## Provider routing remains entirely Admin-owned

Cashfree still owns live automatic execution. Settings-only cutover is unsafe: `_v2_reassess_worker`, `_daily_batch_provider_default`, `create-worker-payout` and cashfree cron/send paths require coherent routing at preparation, dispatch and claim/send boundaries. Preserve Cashfree reconciliation of existing attempts; backup execution is explicit owner-approved only, never automatic. Retain existing ten-per-IST-day allowance, daily 20:00 IST, commissions and bank-independent work. No weekly/Smart adoption.

Review additive `WORKER-CONTRACT.md` instead of introducing competing APIs. Confirm provider-neutral execution and RazorpayX bank rail on current reader, per-payout historical provider/method/UTR/destination, current bank readiness, exact account isolation. Missing fields retain conservative legacy/disabled behavior.

## Controlled acceptance and rollback preparation

Before any approved installation: capture exact live definitions/grants/triggers/configuration/function hashes, identify immutable in-flight obligations and oldest installed clients. Rehearse isolated two-worker tests for ID tampering, bank update during processing, duplicate submit/trigger, stale cached Fund Account, network unknown result, retry and restart; verify no second settlement or automatic Cashfree backup. Use fake accounts/provider stubs, not real payments. Review canonical charge reconciliation and shared-bank recovery dependencies from the 23 Dec audit.

After separate owner approval only: independently deploy security changes and additive readers, verify old Cashfree clients and new Worker package, then separately approve the 30-day financial start/end policy. Rollback presentation/readers must never roll back payment outcomes or reroute uncertain claims. Cashfree/UPI settings remain unchanged during Worker verification.
