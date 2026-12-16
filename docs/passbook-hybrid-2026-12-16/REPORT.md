# Worker bank scan — hybrid follow-up, 16 December 2026

## Result and scope

The original, authorized SBI image now extracts and automatically fills all five fields through the actual registration screen and the shared bank setup/editing form in headless Chromium. This is a verified **web sample fix**, not certification of the installed Android app or a production release. The uncertain holder/account/IFSC fields are highlighted; no AI provider received the image.

| Field | Actual image extraction / form value |
| --- | --- |
| Holder | SHAIK KALEESHA BOKHARI |
| Account | ••••9302 — exact full-number equality verified privately against the supplied original |
| IFSC | SBIN0001881 |
| Bank | State Bank of India |
| Branch | IBRAHIMPATNAM, VIJAYAWADA — exact IFSC directory result |

The directory's branch label is more specific than the passbook's printed “Ibrahimpatnam”. It is not a guessed OCR spelling. Directory information never verifies account existence, ownership or payout eligibility. The independently required confirmation stays blank when account confidence is uncertain. Manual edits remain possible; changing an account clears confirmation.

## Actual root cause and performance

The previous scanner could perform a colour page read, four whole-page rotations, two half-page reads, document crop, sharpen/threshold passes and up to eight line reads. It also disabled model caching. A colourful security cover dominated global contrast; thin faded character strokes were read as T/I and O/0, and IFSC/MICR columns were sometimes recognized as one line. Repeated same-image text readings are correlated and cannot establish confidence.

This follow-up:

- Detects a neutral account-paper band below a clearly coloured cover using pixels, not bank-specific coordinates. Uniform pages stay whole; full-page fallback remains.
- Reads the layout once, tries other orientations only if account-section labels are missing, then reads only the observed account region and at most three selected name/account/IFSC lines.
- Separates IFSC from MICR using recognized word positions, retains stable integer image dimensions, and applies local adaptive thresholding plus raw-line mode to faded holder strokes.
- Returns the pixel-refined name as a review candidate when older readings conflict, rather than treating repeated incorrect readings as high confidence.
- Refuses conflicting account/IFSC readings even when one repeats more often; never substitutes characters to repair a number.
- Caches only Tesseract model bytes, still lazily loaded after choosing a picture; workers, canvases and images are released after each scan.
- Lets Android stop extra orientation attempts once a labelled account section is observed. This is an orientation optimization, never an accuracy claim; ML Kit enhancements and cache-photo cleanup remain.

| Measurement | Actual observed time |
| --- | --- |
| Earlier original-image implementation | approximately 28–30 seconds (previous verified baseline) |
| Current original image, scanner + live directory | 4.3–4.6 seconds |
| Actual registration Gallery flow, selection to populated fields | 5.3 seconds |
| Shared bank form, Camera file-selection path, selection to populated fields | 7.2 seconds (earlier follow-up run 7.7 seconds) |
| Six synthetic clear passbooks | 1.1–3.3 seconds |
| Six synthetic clear cheques | 1.2–1.7 seconds |
| Synthetic rotation/fade/partial/invalid-IFSC cases | 0.9–1.7 seconds |

These are headless sandbox measurements, not p50/p95 or low-end-device guarantees. Selection, UI loading, model startup/download, concurrent checks and directory network latency affect end-to-end time. **The under-five-second target was met in the direct scanner but not consistently in the real forms.** It must not be advertised as a guaranteed maximum. Cold OCR downloads can take substantially longer; local OCR timeout/retry remains bounded.

## Confidence and messages

Field confidence uses actual recognized word/line scores conservatively, not vote counts. Scores are not calibrated probabilities. Native plugin versions without field scores are treated as unverified rather than inventing confidence. Refined conflicting names can be shown only with review highlighting; numeric disagreement stays blank.

A complete message requires all four required bank fields and no unresolved review status among them. Otherwise a nonempty scan says **“Bank details scanned. Please verify the highlighted fields.”** English, Hindi and Telugu are verified. Missing/uncertain fields are listed and highlighted in both forms. Empty, unsupported and network-failure outcomes remain separate and retryable. Branch stays review-only and is not added to any bank submission contract.

## Services and privacy

Primary OCR remains Android bundled ML Kit and lazy browser Tesseract. No OCR images or full extracted document contents are logged, uploaded or permanently retained by the app. Only reviewed form values enter the existing explicit submission flow. No beneficiary registrations, bookings, payments, refunds or payouts were initiated.

The IFSC lookup uses Razorpay's public RBI-derived directory, **not its payment API**. Requests send only a syntactically valid public IFSC, with no cookies, authentication or referrer. Its dataset source is documented at [Razorpay IFSC repository](https://github.com/razorpay/ifsc/). The sample directory result was fetched live from `https://ifsc.razorpay.com/SBIN0001881`. The directory can observe the public code and network metadata; its request-log retention has not been independently established. Failed/invalid/mismatched responses cannot alter local account digits and leave manual editing available. The lookup has a two-second bound and makes no payment calls.

External vision is **OFF and not implemented as a deployed provider transport**. Tested server-only configuration/quota/consent and statistics schemas are staged in `server/hybridPolicy.ts`, with one complete Admin handoff. No key was added and no inference charge was incurred. Monthly AI budget defaults to zero. Suggested daily AI limit is five per verified worker, pending Admin implementation; it does not limit local/manual scanning. These are preparation defaults, not production quotas or operational Admin controls.

## Provider evaluation and illustrative costs

**Provisional recommendation: benchmark a paid Gemini Flash endpoint after owner approval**, because it offers image input and structured output with a cost/speed-oriented model family. OpenAI GPT-6.1 Terra and Anthropic Haiku 5.5 are alternatives for the same controlled synthetic comparison. There is **no measured comparative passbook accuracy or AI latency** because no inference was authorized. No provider is claimed to extract this original more accurately than local OCR. Exact Gateway model availability, surface support and retention must be checked before coding/enabling transport; documentation prices alone do not establish workspace eligibility.

Illustrative standard API costs below assume **2,000 billed input tokens (including image tokens) + 300 billed output/thinking tokens per AI fallback**, without caching, tools, regional premiums or retries. These are estimates, not quotes; large images and reasoning can increase billed tokens. Local scans cost zero in per-call OCR fees. For a fallback fraction of 10%, multiply these estimates by 0.1 for the same total number of scans. Infrastructure/network costs are excluded.

| Candidate | Input/output USD per million tokens | Per AI scan | 100 AI scans | 1,000 AI scans | 10,000 AI scans |
| --- | --- | --- | --- | --- | --- |
| Gemini 3.8 Flash, through 31 Dec 2026 | 0.75 / 3.75 | 0.002625 | 0.2625 | 2.625 | 26.25 |
| Gemini 3.8 Flash, from 1 Jan 2027 | 1.50 / 7.50 | 0.00525 | 0.525 | 5.25 | 52.50 |
| OpenAI GPT-6.1 Terra, documented standard short input | 1.00 / 5.00 | 0.0035 | 0.35 | 3.50 | 35.00 |
| Anthropic Haiku 5.5, under 100k input tokens | 0.10 / 0.50 | 0.00035 | 0.035 | 0.35 | 3.50 |

Sources read during this turn: [Gemini model pricing](https://aistudio.google.com/docs/models/gemini-3.8-flash), [OpenAI model pricing](https://developers.openai.com/api/docs/models/gpt-6.1-terra.md), [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing). Tokenization/image costs differ across providers; identical image dimensions do not imply equal billed tokens.

| Provider | Privacy / retention implications from official sources | Accuracy and latency status |
| --- | --- | --- |
| OpenAI API | API content is not used for training by default. Abuse-monitoring content may be retained up to 30 days, with exceptions; ZDR requires eligibility/approval. Do not equate stateless request settings with ZDR. | Image input documented; no passbook benchmark or measured latency here. |
| Paid Gemini API | Paid content is not used to improve products by default; free-tier content can be. Logging can be on by default for new projects/Interactions, and Interactions state is stored by default unless disabled. Turn off request logging/sharing and use stateless behavior; actual chosen endpoint's abuse retention remains to be verified. | Image and structured output documented; no passbook benchmark or measured latency here. |
| Anthropic API | Official standard policy describes deletion within 30 days with exceptions, agreed ZDR and covered-model distinctions. Verify the exact endpoint's arrangement, not just the vendor name. No express training permission is given. | Extraction-oriented model documented; no passbook benchmark or measured latency here. |

Privacy sources: [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data), [Gemini pricing/data use](https://aistudio.google.com/docs/pricing), [Gemini logs policy](https://aistudio.google.com/docs/logs-policy), [Gemini Interactions storage](https://aistudio.google.com/docs/interactions-overview), [Anthropic commercial retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [Anthropic API retention arrangements](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).

External processing, even with no app-side persistence, discloses sensitive bank images to a provider. The owner's activation approval and per-document worker consent are both required. Gateway endpoint retention, vendor terms and any request logging must all be verified. Never use unpaid data-sharing tiers or automatically replay unknown/billed requests. No real document provider comparison has been performed.

## Configuration and aggregate statistics preparation

`ADMIN-HANDOFF.md` covers Admin-only settings, provider selection, default-OFF owner activation, zero monthly budget, daily limits, confidence thresholds, verified-session ownership, explicit consent, atomic quota/cost reservations, idempotency and safe rollback. New registration before verified identity stays local/manual; no anonymous AI upload API is proposed.

The strict aggregate schema accepts only day/provider/outcome/duration bucket/count/cost. It rejects account numbers and any extra banking content. No live aggregate collection is deployed. Verification statistics in this report summarize synthetic tests and the authorized sample, not production worker activity. Any future per-worker quota ledger must be service-only, short-lived, separate from Admin aggregates and contain no bank fields.

## Changed implementation

- `src/lib/passbookScan.ts`: `scanPassbookInternal`, `reading`, label geometry, bounded region/line reads, model-only cache, native unverified confidence, directory finish.
- `src/lib/passbookImage.ts`: `documentTextBand` pixel-based paper-region detection.
- `src/lib/passbookText.ts`: clipped label parsing, `mergeDocumentReadings` conflict refusal, optional confidence metadata, `scanToForm` independent confirmation for uncertain account readings.
- `src/lib/passbookConfidence.ts`: `assessScanReadings`, `fieldsNeedingReview`, `isCompleteScan`.
- `src/lib/passbookDirectory.ts`: `lookupIfsc`, `applyIfscDirectory` validation and non-sensitive lookup.
- `src/components/bank/PassbookScanCard.tsx`, `BankDetailsForm.tsx`, `src/pages/Auth.tsx`: conservative messages/highlighting and reviewed mapping, retaining existing submission contracts.
- `src/i18n/bankSelfServiceMessages.ts`: Hindi/Telugu review message.
- Native `PassbookOcrRules.kt`, `PassbookScannerPlugin.kt` and native rule fixtures: labelled orientation early exit only.
- Focused confidence/directory/disabled-AI tests and updated message tests; staged server policy/Admin handoff; project rules/roadmap.

## Verification

- Original image through actual registration Gallery: all five fields exact, review message/highlighting and manual holder correction; no signup submitted.
- Original image through shared bank setup/editing component Camera **file-selection** path: all five fields exact, uncertain confirmation blank, manual account correction clears confirmation; no save submitted. This is not a hardware-camera or authenticated existing-worker device test.
- Twelve synthetic clear passbook/cheque images: SBI, HDFC, ICICI, Axis, IDFC FIRST, regional bank; JPEG, PNG, WEBP passed. Directory requests were deliberately isolated for synthetic fictional branch codes, not allowed to change those fixture expectations.
- Five pixel-based synthetic edge cases: 90-degree rotation, upside-down, faded print, partial account, invalid IFSC passed.
- Unsupported HEIC content: no false success, account empty, retry control re-enabled. Valid HEIC support remains dependent on native/browser decoder capability.
- English/Hindi/Telugu scan/review/failure/retry strings verified.
- Existing focused suite: 55 tests passed. New confidence/directory/hybrid preparation suite: 23 tests passed, including repeated weak/conflicting readings, no guessed digits, directory failures/mismatch, owner approval/consent, disabled/zero-budget behavior and no sensitive aggregate fields.
- Independent code review: no retained functional findings; existing lint-rule issues are not claimed fixed.
- Blocked OCR-model download: explicit retry message, blank account and re-enabled Camera/Gallery passed in a fresh browser; no financial call.
- Full sequential suite: **170 files / 1,661 tests passed** in 290 seconds.
- Platform type checks: latest build-error entries report **build OK**; manual production build passed in 5.1 seconds (existing large-chunk advisory remains).
- Pure native Kotlin rules: **10 checks passed**, compiled using temporary Kotlin/JDK 21 tools. This does not compile the Android plugin or verify ML Kit/device behavior.

## Deployment, rollback and remaining release requirements

No application was published, no external AI was enabled, no mandatory-update setting was changed, and no financial/server bank records or policies were modified. This request needs no deployed Edge function or migration for its local web fix. Native optimization requires a newly compiled/signed Android package; release remains owner-controlled.

Before release: compile/sync the current web assets, run native rule and release checks with JDK/Android SDK, verify actual Gallery/Camera scans of the original on low-end phones, confirm manual editing/retry/background/resume behavior, and obtain publishing approval. Android SDK/full native package compilation and physical-phone verification are not available in this sandbox; pure rules were compiled separately with temporary Kotlin/JDK tools. This repository has no native iOS target; no iOS device/update claim is made.

AI transport, server persistence for Admin controls/quotas/statistics, verified provider retention, real-provider accuracy/latency benchmarking and activation remain separate gated work. All external flags stay OFF. End-to-end under-five-second performance remains unproven. Non-Latin document text accuracy is not certified by English Tesseract/Latin ML Kit; UI translations do not imply multilingual OCR certification.

Rollback is scoped: restore only these scanning-source changes to the preceding release while retaining manual bank entry and the prior completed scan fixes; rebuild the native package if needed. No database restore, payout changes, bank record rewrite or provider rollback is required because no financial/server schema changes were deployed.
