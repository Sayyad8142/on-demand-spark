# Single Admin handoff — disabled hybrid bank scanning

Prepare an Admin-only “Bank document scanning” settings screen and server service for Didi Now Partner. Do not enable external processing, publish apps, send any real passbooks to a vendor, run financial transactions, or change existing bank/beneficiary/payout contracts.

## Current Worker source

The Worker uses bundled Android ML Kit and lazy browser Tesseract, conservative field confidence and a public IFSC directory. Both registration and the common bank setup/editing form fill the original SBI image correctly in web verification. Uncertain values remain highlighted and uncertain account readings do not fill confirmation. Local images/results are never stored or uploaded. There is no deployed AI endpoint or production scanning statistics collector.

Use `server/hybridPolicy.ts` in this package as the validated server-only policy contract. Do not expose configuration through public app_config. Do not put credentials in settings JSON or in the Worker bundle.

## Settings to prepare

- External fallback enabled: **OFF**.
- Provider selector: OpenAI / Google / Anthropic. Google Gemini Flash is a provisional candidate, not an approved selection. Verify current authenticated Gateway availability, permitted image surface and endpoint retention before assigning the exact model ID. Reject unknown IDs server-side.
- Local primary: ML Kit on Android, Tesseract on browsers; external provider selection must not replace local processing.
- Maximum AI attempts per verified worker per IST day: suggested **5**, including failed/unknown attempts. Keep local scans available when AI quota is exhausted.
- Monthly AI budget: **USD 0** until owner approval; store integer micro-USD, not floating-point money. No scan may exceed the configured budget.
- Confidence thresholds: suggested holder 95 / account 85 / IFSC 85. OCR scores are not probabilities. Repetition cannot increase confidence, digit disagreement stays unresolved, and AI self-confidence cannot override conflicting account evidence.
- Separate owner-authorized activation secret: **OFF**. Admin toggle alone cannot authorize external processing.

## Server contract and security

1. Verify worker identity using the current verified-session worker resolver, never a supplied worker/user ID. Reject unauthenticated callers. New registration before verified identity must remain local/manual; never introduce an anonymous AI upload endpoint.
2. Return only a safe capability (`available: false` by default). Never send private budgets, credentials or unrestricted model configuration to anonymous callers.
3. Require explicit per-document consent explaining provider destination, purpose, retention and cost. An Admin ON toggle is not worker consent.
4. Validate MIME by bytes, max 12 MB, supported image dimensions and structured output. Only accept the account-section image in request memory; do not use persistent storage, public links or a Files API. Never log payloads, extracted text, account values, request bodies or provider responses.
5. Local missing/low/conflicting/faded recognition is the trigger. Do not call AI on app opening, automatic retries or successful high-confidence scans.
6. Before inference, atomically reserve a per-worker daily attempt and worst-case monthly token cost, including in-flight/unknown requests. Maintain short-lived internal reservation IDs with verified worker scope; use an account-keyed opaque idempotency token. Client estimates cannot authorize spending. Do not reset an unknown outcome to permit a second charge.
7. Implement Gateway model calls only with the current `@lovable.dev/ai-gateway` SDK inside server execution: install/update, discover workspace availability, generate types, inspect model/surface definitions, use structured streaming output, and respect current retention policy. No raw API proxy, browser credentials or timer-based replays. Preserve provider denials and unknown billed outcomes. The transport is intentionally not implemented in this package before approval and catalog/privacy validation.
8. Output only holder/account/IFSC/bank/branch with null for unreadable fields. Never guess digits, infer the holder from worker identity, or correct spelling from a known-person list. Keep conflicts visible for review. Directory confirms bank/branch, not account existence/ownership.
9. Review remains mandatory. Never call submit_my_bank_details, register_worker_v2, Cashfree, Razorpay or any payout function as part of extraction.

## Statistics without banking data

Prepare service-only write access and verified Admin-only read access for daily provider/outcome/duration-bucket counters and actual cost micro-USD. Validate with `aggregateSchema`; no images, account fields, names, IFSC codes, OCR text, provider response content, worker IDs or device IDs in aggregate rows. Apply suppression to small groups (for example, minimum 10 scans) and avoid precise timestamp drilldown.

The private quota ledger may need a verified worker key and short-lived reservation ID; restrict it to the service and retain only what quota/accounting enforcement needs. It is not an Admin performance or financial report. Keep it separate from aggregate statistics. Config/storage implementation and persistence are pending, not deployed or represented as operational controls.

## Acceptance tests and release gate

Use synthetic documents only before owner-approved vendor benchmarking. Test anonymous/forged/customer/other-worker denials, own-worker authorization, no consent, OFF/config missing, zero budget, daily limit, concurrent reservations, unknown billed outcomes and duplicate IDs. Test no sensitive logs/storage and no financial calls.

Compare exact field accuracy and p50/p95 latency against the same synthetic set across permitted OpenAI/Gemini/Anthropic models; no claim of superiority from model marketing. Confirm actual retention with the chosen Gateway endpoint as well as the vendor, disable request logging/sharing, and obtain owner approval before real document evaluation or spending.

Deploy only the disabled capability/config/statistics service after those tests and verified Admin role access. Keep release activation OFF. Worker image-upload UI and SDK inference transport need a coordinated future implementation/release after owner approval; this handoff is not a working AI service.

## Rollback

Turn external processing OFF, stop new reservations and let existing authorized requests finish; do not automatically resend unknown requests. Preserve non-sensitive cost/reservation accounting. Revert only the new scanning settings/capability/statistics resources. Worker local scanning/manual bank entry continues. Do not alter existing bank records, auth policies, financial functions or restore the entire database.
