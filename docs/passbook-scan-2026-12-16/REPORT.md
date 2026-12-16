# Bank scan investigation — 16 December 2026

## Status
Not resolved. The original authorized SBI image was exercised through local OCR and the actual BankDetailsForm in Chromium. Full correct holder and branch extraction has not passed. No production deployment, publication, financial mutation, beneficiary registration, or mandatory-update change occurred.

## Confirmed causes
1. PassbookScanCard treated **any** populated value, including optional branch alone, as complete extraction. The original image initially returned four empty required fields and `TBRAHIMPATNAM` as branch, reproducing the reported success-with-empty-fields problem.
2. Whole-page OCR/contrast is dominated by the colourful upper cover; the pale lower account page loses letters and labels. OCR reads edge-clipped `ame:` / `ccount No.` while the parser required the complete labels. The account number itself is readable, but could not be mapped before parsing improvements.
3. OCR reading votes can prefer repeated wrong name spellings. Conflicting holder/branch spellings now remain blank instead of being presented as trustworthy.
4. Both bank setup/editing and signup captured stale account state while recognition ran. Manual account edits made during scanning could be overwritten. Current-state mapping now preserves those edits.

No OCR API, key, login, Edge Function or storage-policy denial is on this scan path: Android uses bundled ML Kit, web uses lazy local Tesseract. Recent database authorization changes are not needed or weakened. This is a local recognition/parsing/presentation defect; it does not establish the exact behavior of an installed older Android build.

## Changes
- `src/components/bank/PassbookScanCard.tsx`: complete/partial/failure messages; complete requires all four required fields; web 90-second timeout with worker cancellation; Camera/Gallery remain explicit retry controls.
- `src/lib/passbookText.ts`: tightly bounded edge-clipped label recognition; visible SBI passbook identity (not inference from IFSC); `hasRequiredPassbookFields`; conservative `mergeDocumentReadings` for conflicting holder/branch spellings.
- `src/lib/passbookScan.ts`: original-colour and split-line readings, independently enhanced halves, geometry-based labelled-line refinement, immediate canvas cleanup and abort check after model initialization.
- `src/components/bank/BankDetailsForm.tsx` and `src/pages/Auth.tsx`: preserve manual account edits during asynchronous scanning.
- `src/i18n/bankSelfServiceMessages.ts`: English-message fallbacks with Hindi/Telugu translations for processing, partial, complete-failure and retry messages.
- Focused regression tests in `src/lib/__tests__/passbookLayouts.test.ts`, `passbookScanMessage.test.tsx`, `passbookForm.test.tsx`, `signupPassbook.test.tsx`.

Existing independent matching-confirmation validation and the prior scan-copy behavior are preserved. A manual account edit clears confirmation. Branch remains editable and review-only; it is not added to beneficiary submission.

## Original SBI evidence (account masked)
Before: holder empty; account empty; IFSC empty; bank empty; branch `TBRAHIMPATNAM`; processing 27.9 seconds. This incorrectly reported successful detection.
Intermediate actual-form verification: account `***9302` exactly matched the image in-memory; IFSC `SBIN0001881`; bank `State Bank of India`. Holder was `SHATK KALEESHA BOKHART`, branch `TBRAHIMPATNAM`, both incorrect. No hardcoded values, digit replacements, or image-specific coordinates were introduced. Final local scanner result (28.4–29.7 seconds): holder `SHATK KALEESHA BOKHART` remains incorrect, account `***9302` and IFSC `SBIN0001881` match, bank is State Bank of India, branch is blank due to conflicting readings. The actual form populates these values, and manual account corrections clear confirmation. All four required fields are nonempty, so the complete-review message is shown; that message is not proof of character-level accuracy. This remains an unresolved OCR accuracy issue.

Expected image values supplied by owner: holder SHAIK KALEESHA BOKHARI; bank State Bank of India; account ending 9302; IFSC SBIN0001881; branch Ibrahimpatnam. Expected values were used only in private verification assertions, not app code or repository fixtures.

## OCR, cost and privacy
Existing on-device ML Kit (Android) / lazy Tesseract.js (web) retained. No paid AI/vision service added. Per-scan external OCR charge: zero; CPU/battery and initial public model download still apply. Browser measurements above are sandbox timings, not low-end phone guarantees. The scanner never uploads image contents, OCR text or account numbers; temporary canvases and workers are released. Native camera cache cleanup was inspected, not exercised on hardware.

A float higher-accuracy model was evaluated locally; the installed engine aborted on a missing internal SIMD function. It was not integrated. No passbook was sent to an AI vendor.

## Remaining limits / release gates
- Full original SBI holder/branch accuracy remains blocked by local OCR recognition. Do not mark resolved. Do not guess missing account digits or repair OCR letters into IFSC digits.
- A valid IFSC format is not a bank-directory lookup. No new external bank lookup was introduced; bank/branch directory validation remains unverified.
- English/Latin OCR models do not guarantee Hindi/Telugu-only document recognition, despite multilingual parser labels and translated interface messages.
- HEIC works only where the platform decoder supports it; unsupported browsers show the JPG/PNG fallback. JPEG/PNG/WEBP use the browser image decoder; Android uses its native decoder.
- No iOS native project exists here; iOS device support was not claimed or added. Native Android Camera/Gallery, device performance, permissions and closed-app recovery require a signed Android build and device checks.
- Six generated synthetic document images (SBI, HDFC, ICICI, Axis, IDFC FIRST, Telangana Grameena) passed full OCR extraction in PNG/JPEG/WEBP; measured 1.1–1.3 seconds each. Rotated, faded, partial, invalid-IFSC, unsupported and repeated-scan image checks also passed. These are synthetic, not proof of real-world bank/layout accuracy.
- No app was published. The changes are source/preview only. Android installation of these frontend changes needs the normal approved mobile release process; no forced update was enabled.

## Rollback
Restore only the files listed above from the pre-request revision, then rebuild/reinstall the affected client. There are no database, Edge Function, storage or financial changes to roll back. Existing unrelated security/booking changes must remain intact.

## Verification
- Focused final regression: 5 files / 55 tests passed (parsing, messages, manual corrections, signup, submission boundaries).
- Final full sequential regression: 168 files / 1,638 tests passed in 281.6 seconds. No application test failures or test timeouts.
- Latest platform typecheck: build OK. Production `bun run build`: passed (existing large-chunk advisory).
- All four new messages verified in English, Hindi and Telugu using actual loaded i18next resources.
- Independent code review: no retained functional findings; it did not establish original-image OCR accuracy.
- Native rule implementation inspected, not changed. Camera hardware, successful HEIC decoding and low-end Android timing remain unchecked.

- Browser Camera file-selection path: synthetic document automatically filled all required fields; actual camera hardware was not exercised. Original Gallery form mapping was exercised without submitting.
- Native pure-rule command could not run because `kotlinc` is absent from this sandbox; this is an environment limitation, not a failing application assertion.

- Browser blocked-model-download check: retry message displayed, account remained empty, Camera/Gallery re-enabled.
- Unsupported HEIC-content check: format fallback displayed, no false success or bank submission. This does not prove valid HEIC decode support.
- Six additional synthetic cheque images (same bank matrix) passed full OCR mapping across PNG/JPEG/WEBP; measured 1.0–1.3 seconds.

- Actual signup Gallery flow: synthetic community read stub, authentication requests blocked; local document extraction populated holder, account and IFSC correctly. No registration/OTP was sent.

## Final deployment and manual actions
Source changes committed in `9c60438e`; verification report finalized separately. No remote push was performed by the agent; the platform saves commits after the turn. No production app/Edge/database deployment occurred. Do not publish or enable a mandatory update from this report. Original-image exact holder/branch extraction and native-device testing remain open. External vision would require approval for the destination/privacy model and any paid cost before use; it has not been enabled.
