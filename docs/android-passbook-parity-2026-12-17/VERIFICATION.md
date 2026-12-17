# Android passbook parity — verification and physical-device handoff

## Decision

NO-GO for declaring the Android incident fully resolved. Corrected native source compiles and is included in an installable test APK, but no physical Android phone is attached. Actual Camera/Gallery OCR, OEM image formats, WebView variants and installed-build identity remain mandatory device gates.

## Confirmed audit versus unconfirmed device cause

The preview and Android do **not** run the same OCR engine. Browser scans use lazy Tesseract with paper-band/labelled-region refinements. Android uses a registered custom Capacitor `PassbookScanner` plugin with bundled Latin ML Kit. It launches full-resolution camera output through FileProvider and Gallery through `ACTION_GET_CONTENT`, opens content URIs with ContentResolver and decodes directly to Bitmap. No Camera plugin, Blob/Base64/WebView image conversion, Tesseract worker or WASM is involved on Android.

Confirmed native weaknesses: block traversal was not spatial reading order; wide-gap splitting could separate labels and values; cover text rather than account labels dominated orientation scoring; native lacked the preview's neutral-paper-band reread; early power-of-two sampling discarded resolution; native discarded genuine ML Kit confidence. The old shared status reported bank-name-only extraction as “Bank details scanned”; empty fields received “Please verify”. These defects are demonstrated in source and isolated native/adapter/form tests, **not claimed as the proven physical phone root cause**. No device log, installed APK checksum, WebView version or Android OCR payload from the reported failure was available. Engine recognition differences, image quality, stale installed code and conflicting readings cannot be distinguished on that phone yet.

The supplied historical SBI image is available and was tested locally. The newly mentioned comparison screenshots were not identifiable among the mounted attachments. No real document was sent to external OCR or AI.

## Corrections

- Native: spatially groups overlapping lines from separate ML Kit blocks; preserves explicit label/value pairs across blank printed columns; scores labels above cover prose for orientation; reads both contrast levels and a neutral-paper account band; preserves more pre-resize pixels; handles all EXIF quarter-turn/mirror cases; bounds OCR to 90 seconds after selection; releases native busy before resolving/rejecting; recycles temporary bitmaps.
- Genuine minimum native word confidence is passed in memory to the shared conservative field scorer. Repetition cannot manufacture confidence. Conflicting numeric values remain blank; old plugins without scores remain review-only.
- Only high-confidence valid numeric account evidence fills both account inputs. Review/unavailable evidence requires independent confirmation. Leading zeros stay strings. Manual account edits clear confirmation; all deliberately edited fields, including blanks, win.
- A subsequent partial or unreadable extraction clears untouched prior automatic values, never deliberate edits. Processing errors leave existing inputs intact.
- Both registration and Payment Details use the same corrected scanner card and mapping. Messages distinguish scanning, complete populated/matching extraction, partial extraction, unreadable extraction and processing error. Missing fields say not detected. Retry reopens the chosen Camera/Gallery source, never retains a document. A post-commit animation frame scrolls to the first missing/review field.
- Local-only metadata logs: scanner revision 2, native app version/build, platform/WebView, source, image format/dimensions/bytes, conversion/initialization flags, duration and fixed error code; JS logs field-presence/confidence and application-presence flags only. No image, URI, filename, holder, account, raw OCR text or bank values are logged/uploaded. Remote transport remains absent.
- English, Hindi and Telugu messages tested. Bank design, Cashfree submission contracts, login, dispatch, payout and account ownership logic are unchanged.

## Field-by-field local browser results

| Input | Holder | Account | Confirmation | IFSC | Bank | Branch |
| --- | --- | --- | --- | --- | --- | --- |
| Supplied SBI photo | populated, masked | populated, masked | empty: review evidence | populated, masked | populated | populated, masked |
| Synthetic PNG/JPEG and 90-degree image | ASHA RAO (invented) | 00*******89 (invented) | matching high-confidence copy | safely blank | populated | populated |
| Unreadable white image after previous scans | empty | empty | empty | empty | empty | empty |

The synthetic SBI IFSC's mandatory zero was actually recognized as G by Tesseract. A standalone synthetic-only OCR diagnostic confirmed this; the parser correctly refused to “repair” the code. This is recorded as partial extraction, not a complete accuracy pass. The supplied SBI photo's five bank fields genuinely appeared in visible inputs in registration and the isolated actual shared Bank Details form. Its uncertain confirmation remains empty per the latest owner rule.

No OTP, worker registration, bank save, beneficiary creation or payout was performed. Public directory responses were intercepted in browser scenarios; only local recognition was real. Shared Payment Details component testing used the actual form mounted in isolation, **not a signed-in live worker page**. Manual correction, rescan protection and visible confirmation mismatch passed.

Additional real local synthetic OCR: blurry/low-resolution JPEG yielded partial review-only fields; large 4000px JPEG and WebP yielded partial fields without crashing. Warm-cache browser offline recognition failed; the browser currently still relies on external worker/core initialization even when model bytes are cached. Native ML Kit models are packaged for offline operation, but physical airplane-mode verification is pending. No offline claim is made for web.

## Automated and package evidence

- Focused scanner/field/native-adapter/signup tests: 103 passed before three additional localized-message tests; localized message suite 11/11 passed.
- Complete final regression: **210 test files / 1,967 tests passed**, exit code 0.
- Latest platform checks: build OK. Production Vite build passed with existing non-blocking chunk/dynamic-import warnings.
- Capacitor sync and Android permission/bundle check passed; all 108 dist files byte-identical in `android/app/src/main/assets/public`.
- Java 21 / Android SDK 36: `testDebugUnitTest assembleDebug assembleRelease` passed. **21 suites / 160 native tests; zero failures/errors/skips**. Four new pure native tests cover label gaps, noise, orientation scoring and scale.
- APK inspection confirmed bundled ML Kit model/config files, OCR native libraries for arm64/armv7/x86/x86_64, revised scanner form code, and no test bank photos in app assets. Android does not need browser Tesseract worker/WASM/language assets for its scan path.
- Test APK package `app.didisnow.worker`, versionName 10.0.10, versionCode 110, min SDK 24/target 36; Android Debug signing verified.
- Test APK SHA-256: `6c8551bf6eae316e39d0f7b839cc94f7434dbe42fe009d783d3849a8bb262bac`.
- Unsigned release APK built and inspected, SHA-256 `660f57e45d533639ad97c90d267c9a9d76638c8919afad9936c395cd0933d609`.

The debug APK is **not** a production update: its signer differs from the owner's upload/Play signer. It cannot overwrite a production-signed installed app. Do not uninstall a worker's live app or erase active sessions to force installation. Use a spare authorized test phone with no production installation, or sign the unsigned release artifact in the owner's existing signing environment. Build number 110 is unchanged; it is not Play clearance or proof the user's existing 10.0.10 contains these changes. Use APK checksum and local `scanner_revision:2` evidence.

## Physical-device verification instructions

1. On a spare test device, install the supplied test APK. Record Android model/version and WebView version. Do not submit bank details; no beneficiary or real payout is needed.
2. In Create new account, complete basic details only, open Step 2, choose Gallery, select the exact SBI image. Check every visible bank field and account confirmation according to confidence. Repeat using Camera with a well-lit uncropped photo. Repeat in Payment Details with an isolated authorized test worker.
3. Repeat JPEG/PNG/WebP and supported phone HEIF/HEIC, 90/180/270 rotations, low-resolution/blurred and large images. Unsupported formats must fail honestly, never fill guessed digits.
4. Scan the same image twice; then a different document and a blank image. Old untouched automatic fields must clear. Correct fields manually while scanning and afterwards; they must persist. Account edits must clear confirmation; mismatches must block the existing validation.
5. Repeat in English/Hindi/Telugu, airplane mode, a low-memory phone and another supported WebView. Check no frozen busy state or overlaps after cancel/retry/background.
6. Capture **only** filtered privacy-safe diagnostic lines: `adb logcat -s PassbookScan:D` for native metadata, plus the fixed `[PassbookScan]` / `[PassbookScanForm]` flags if using authorized local WebView debugging. Do not collect general logs, screenshots with exposed banking values, raw OCR or images for remote transport. Inspect locally; redact any unrelated output before sharing.
7. Confirm revision 2, conversion true, initialized true, duration/code and per-field flags. This separates installed-code, conversion, initialization, recognition and form-update failures. Send only the device/version and sanitized flags if further diagnosis is needed.

## Review and preservation

Independent review returned no functional findings but incomplete coverage: generated bundles and prior login SQL/history were not fully reviewed. Its applicable open question about clearing old automatic values after zero-field extraction was resolved and tested. Prior login SQL/config was not changed here; package assets were hash/marker checked independently. This is not described as a comprehensive clean audit.

No production SQL, auth configuration, beneficiary, payout, remote diagnostic transport, publishing or Mandatory Update change occurred.

## Changed source files

- Native: `PassbookScannerPlugin.kt`, `PassbookOcrRules.kt`, new `PassbookOcrRulesTest.kt`.
- Shared UI: `PassbookScanCard.tsx`, `BankFields.tsx`, `BankDetailsForm.tsx`, signup callback in `Auth.tsx`.
- OCR/form policy: `passbookScan.ts`, `passbookText.ts`, `bankFormScan.ts`.
- Localization: `bankScanMessages.ts`, `i18n/config.ts`.
- Tests: `bankFormScan`, `passbookConfidence`, `passbookForm`, `passbookScanMessage`, `passbookText`, `signupPassbook`.
- Supporting files: bank folder guidance, this report, roadmap and regenerated Android public bundle.
