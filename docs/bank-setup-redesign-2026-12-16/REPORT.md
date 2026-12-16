# Worker bank setup redesign — 16 December 2026

## What changed

Registration, existing-worker setup and account editing now share clean rounded fields in the requested order. The neutral dashed scanning section is below holder, account, confirmation, IFSC, bank and branch. Pink is reserved mainly for the main action. The registration bank step has a back button and compact progress label; supported Skip for now remains available even with partially entered details. Existing-worker setup/editing shows the focused form instead of stacking payout-status cards above it; the normal payout summary remains unchanged outside editing.

Inputs have 48px heights, readable labels, numeric keyboards where relevant, inline mismatch errors and a small green matching icon. Uncertainty stays next to the affected field, including nonempty values and manual corrections; the large scanner warning list is removed. Validation focuses/scrolls to the first invalid field. Actions remain in normal document flow rather than covering fields with a fixed footer. English, Hindi and Telugu use the existing translation system.

## Confirmation behavior and evidence

`scanToForm` copies an account only when its field evidence is explicitly high and its value is 9–18 digits. Missing confidence is not silently treated as high. `mergeBankScan` is shared by both forms and preserves all manually edited values, including intentionally cleared values and independently typed confirmation. A manual account edit always clears confirmation. Repeated scans replace untouched scanned values, not manual edits. Matching copied inputs are not independent account verification.

The original SBI photo was actually scanned again through registration Gallery, shared setup Camera file-selection, and editing Gallery. All five extracted details exactly matched the authorized image: holder SHAIK KALEESHA BOKHARI, account masked here as ••••9302 (full exact match checked privately), IFSC SBIN0001881, State Bank of India, branch IBRAHIMPATNAM, VIJAYAWADA. First timings: 6.34s registration Gallery; 7.14s setup Camera file-selection; 6.72s editing Gallery. Final repeat: 6.41s / 8.96s / 6.20s respectively while regressions ran. This UI request does not establish a new OCR speed guarantee. No OCR engine/preprocessing changes were made for this UI request.

**The original photo's account evidence remains `review`, so its confirmation intentionally remains empty.** This is the required low-confidence exception, not a failed mapping. High-confidence confirmation autofill is verified by isolated component/rule tests AND real local OCR of a clear synthetic passbook through BOTH registration and shared Camera file-selection forms (leading-zero account copied into confirmation, matching indicator shown; later account edit cleared it). No confidence was increased to make the original document bypass independent confirmation.

Manual mismatch errors, correction clearing, IFSC lookup and changing an IFSC to another bank were exercised in the browser. Automatic bank/branch metadata is cleared/refreshed when IFSC changes; manual bank/branch values stay intact even during directory replies. The independent reviewer identified this stale-metadata edge case; it was fixed and covered in both forms.

## Scope preserved

ML Kit, Tesseract, image processing, confidence assessment, IFSC directory transport, disabled AI policy, native plugin, submission/registration RPCs and payout calculations are unchanged. Branch and scan confidence remain display-only and are not sent in bank registration. Existing server `can_edit` continues to decide editing access. No database migrations, Edge deployments, paid AI, financial tests, real account/beneficiary submissions, publishing or mandatory update were performed.

## Checks

- Original image: all five details exact in three real form configurations; account confirmation follows conservative review evidence.
- Browser: registration's full local flow through review, shared setup/edit component, actual AccountDetails page with isolated worker/session/server fixtures, supported Skip, mismatches, matching indication, first-invalid focus and directory refresh.
- Mobile layout: 320/390/412px in English/Hindi/Telugu; no horizontal overflow; scanner and main action reachable. Screenshots visually reviewed.
- Focused regression: 96 tests across six suites passed before final full-suite run. Includes low-confidence/no-confidence/invalid digits, conflicts, repeated scans, edits while scanning, independent confirmation, masked-account privacy, server edit permissions, Cancel and unchanged payout contracts.
- Initial full-suite run overlapped final edits: two confidence fixture failures, not environment timeouts or payout defects. One loaded the pre-final digit guard while a new test was added; the other older fixture lacked the now-required high-confidence evidence. Final source/fixture corrections pass the focused rerun.
- Final full regression: **172 files / 1,682 tests passed**, sequential files with capped workers, 284.76s. No failures/timeouts. Final follow-up focused tests: 37/37.
- Type checks: latest platform build-errors entries after final source changes report **build OK**.
- Production build: `bun run build` **passed**, 4.66s. Existing large-chunk warnings remain; no unrelated performance refactoring.
- Independent review: one medium stale-IFSC metadata finding fixed and covered; no second review requested.
- All 23 bank-screen labels/states checked in en/hi/te with no untranslated Hindi/Telugu entries.

## Release and rollback

Changes are prepared for the next signed Android release; nothing published. No backend release is necessary. Use `docs/android-final-release-2026-12-16.md` for the existing Mac/signing sequence, with the latest bank-redesign source rather than its older baseline/test counts; verify the next versionCode against the current Play maximum. This UI request does not bump versions or regenerate native assets. Physical low-end Android camera/gallery selection, keyboard/viewport behavior, screen-reader interaction and installed ML Kit remain release gates. Browser Camera uses a file chooser, not physical camera hardware. This repository has no native iOS target; browser checks do not certify native iOS behavior.

Rollback is a source-only release rollback to the previous bank presentation/mapping; no database or financial rollback is needed. Preserve commit 42f6a949 OCR improvements and server contracts. Do not roll back the confidence boundary by treating unknown evidence as high.

## Changed implementation

- `src/components/bank/BankFields.tsx`: shared presentation, directory read, review/matching/error messages and invalid-field focus.
- `src/components/bank/BankDetailsForm.tsx`: shared scan merge, manual-edit state, minimal setup/edit.
- `src/components/bank/PassbookScanCard.tsx`: compact neutral section, lower loading/success text, no warning list.
- `src/pages/Auth.tsx`: minimal optional bank step, shared fields and mapping, existing registration contract preserved.
- `src/pages/AccountDetails.tsx`: focused setup/edit presentation, normal status page retained.
- `src/lib/bankFormScan.ts`, `src/lib/passbookText.ts`: confidence-aware mapping; OCR parsing unchanged.
- `src/i18n/bankSelfServiceMessages.ts`: new en/hi/te display strings.
- Focused form/rule/page tests and confidence-bearing legacy fixtures.
