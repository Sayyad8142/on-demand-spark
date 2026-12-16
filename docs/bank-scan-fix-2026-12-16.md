# Bank document scan fix — 16 December 2026

## Confirmed causes and reproduction limits
The active Camera/Gallery flow already uses device-local OCR, not the legacy `extract-bank-details` upload function. Both signup and bank editing share PassbookScanCard and the same parser. No cloud OCR or provider change is needed.

An anonymized multi-column SBI-shaped text fixture reproduced a missing holder name: the parser collapsed spaces before separating adjacent CIF/nominee/branch labels, causing the holder validator to reject the combined line. Labelled IFSC characters separated by spaces were also rejected. These two tests failed before the fix and passed afterward. A further regression reproduced nominee registration being accepted by the unlabelled cheque-number fallback; nominee/nomination/registration lines are now explicitly excluded. Branch extraction and review did not exist. Browser preprocessing discarded the original full page whenever its brightness-based crop detected bounds; shadows/stamps could remove relevant content. Both engines tried quarter turns only for portrait pictures and never tried upside-down documents. These are confirmed code gaps, not a proven explanation of the user's exact zero-field result.

The referenced SBI passbook attachment was not identifiable among the available uploads. Exact account holder/account/IFSC accuracy on that document remains unverified; no real banking details were hardcoded. Reattach the original sample to complete the specific reproduction.

## Changes
- `src/lib/passbookText.ts`: split adjacent labelled columns before normalization, read spaced IFSC without substituting digits/letters, optional labelled branch extraction, independent merge/count.
- `src/lib/passbookScan.ts`: preserve full page as the first reading, optional crop as another reading, all quarter-turn orientations, clearer unsupported-format error.
- `android/app/src/main/java/app/didisnow/worker/PassbookOcrRules.kt`: all quarter-turns for either aspect ratio.
- `android/app/src/main/java/app/didisnow/worker/PassbookScannerPlugin.kt`: tolerate absent EXIF, add gentle contrast reading for faded print, bound each ML Kit recognition call.
- `src/components/bank/PassbookScanCard.tsx`: list missing/uncertain fields and format guidance; preserve partial success and progress.
- `src/components/bank/BankDetailsForm.tsx`, `src/pages/Auth.tsx`: editable branch review on both flows; branch remains local and is not added to registration RPCs.
- `src/i18n/bankSelfServiceMessages.ts`: Hindi/Telugu translations for new guidance.
- `src/lib/__tests__/passbookLayouts.test.ts`, `src/lib/__tests__/passbookForm.test.tsx`, `scripts/passbook-rules-check/PassbookRulesCheck.kt`: anonymized extraction, review-only branch and rotation regressions.
- `src/components/bank/AGENTS.md`, `roadmap.md`: safety boundaries and remaining verification.

## OCR engines and privacy
Browser: existing Tesseract.js 7, English LSTM, lazy model download. Native Android: existing bundled Google ML Kit Latin text recognition 16.0.1. No sensitive image upload, OCR API or new provider. Images/results are transient; native camera cache is deleted; gallery originals remain untouched. OCR never registers a beneficiary or authorizes a payout. Worker confirmation and the existing submission contracts are unchanged. Branch is display-only to avoid changing those contracts.

## Before/after and checks
Before: multi-column holder blank, branch unavailable, spaced valid IFSC blank; restricted orientation attempts and crop-only browser input.
After: anonymized fixture extracts holder, exact leading-zero account, IFSC, visible bank and branch. Real headless Chromium Gallery selection plus Tesseract filled all five fields and account confirmation. No submit button was pressed and no test beneficiary/payout was created. Focused parser/form/signup suite passed 49 tests after the final nominee safeguard. Extended real-browser checks passed for PNG, JPG and WEBP gallery uploads, upside-down documents, faded partial IFSC extraction through the Camera file chooser, and blank/invalid images preserving previous form values. This browser Camera check exercises image selection, not physical camera hardware. Full sequential offline suite passed: 161 files / 1,594 tests, no failures or timeouts. The final nominee regression was additionally exercised in the post-edit 49-test focused run. Seven pure native OCR rules passed; permission-bundle verification passed against existing dist (not a newly compiled AAB). Latest automatic build validation passed.

## Android and limits
A new signed AAB is required because native scanner code changed; web changes also need the latest assets synced. Seven pure native OCR rule checks passed using temporary Nix Kotlin/JDK 21. Full Android compilation and physical-device checks remain unavailable because no Android SDK or physical device is connected. On the signing Mac, run the existing release instructions, including `bun run passbook:rules`, `bun run android:sync`, Android compilation/signing and Camera/Gallery checks on physical phones before release. Do not reuse the old source archive as the final release source.

Supported web formats depend on the browser decoder (JPG/JPEG/PNG/WEBP); unsupported HEIC/other mobile images show conversion guidance. Native format support depends on Android's decoder. Faded handwriting, severe blur, perspective distortion, occlusion or conflicting OCR remain manual-review cases. IFSC validation proves format, not actual branch existence. Mild tilt is handled by the OCR engines; arbitrary perspective correction and handwriting reliability are not guaranteed. Printed headings for SBI/HDFC/ICICI/Axis/Union/Canara/Baroda and known regional banks have anonymized parser coverage; unlisted banks can use an explicit Bank Name label. No claim of universal bank-format accuracy is made.

No production deployment, migration, score correction, real bank registration, real payout, provider configuration change or publication was performed.
