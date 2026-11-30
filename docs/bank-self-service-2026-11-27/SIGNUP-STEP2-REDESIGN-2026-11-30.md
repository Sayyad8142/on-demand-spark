# Signup Step 2 bank redesign — verification report

Date: 2026-11-30  
Scope: Worker App preview/source only. No backend, payout, Cashfree, dispatch, release or publication changes.

## Root cause

SOURCE: `scanToForm()` in `src/lib/passbookText.ts` deliberately returned `confirmation: ""`. Both signup and the shared Profile bank form then explicitly assigned that blank value. OCR had already extracted the account number; the empty confirmation field was caused by this previous manual-confirmation safeguard, not by a failure to detect the number.

The owner-requested rule now copies the same clearly extracted digits into Account Number and Confirm Account Number. Review and matching validation remain mandatory. Any later manual edit to Account Number clears confirmation so the updated number must be confirmed.

## Implemented changes

- `src/pages/Auth.tsx`: compact Step 2 spacing, progress, logo and inputs; compact Back, Continue and text-only Skip actions; normal-flow safe-area-friendly actions; inline field errors; step changes reset scroll; numeric account keyboards; IFSC uppercase/sanitization; matching OCR confirmation; manual account edits clear confirmation.
- `src/components/bank/PassbookScanCard.tsx`: compact scanner with the requested heading/description, side-by-side Camera and Gallery buttons, and one-line review success message. Local-only OCR behavior is unchanged.
- `src/components/bank/BankDetailsForm.tsx`: the same OCR confirmation/manual-edit behavior in My Profile, compact fields, and validation beside the relevant input.
- `src/lib/passbookText.ts`: `scanToForm()` copies only the extracted account string into confirmation; missing accounts remain blank and leading zeroes remain intact.
- `src/lib/bankOnboarding.ts`: display-only mapping from existing validation messages to their fields; registration validation and RPC payload are unchanged.
- `src/i18n/bankSelfServiceMessages.ts`, `src/i18n/bankOnboardingMessages.ts`: English source text plus Hindi and Telugu display translations.
- `src/components/bank/AGENTS.md`: updated the OCR review/confirmation boundary.
- Tests updated in `src/lib/__tests__/passbookText.test.ts`, `passbookForm.test.tsx`, `passbookScanMessage.test.tsx`, `signupPassbook.test.tsx`, and `optionalSignupBank.test.ts`.

## Verified

- Focused regression tests: **40 passed** across 5 files.
- Full regression suite: **1,136 passed** across 113 files.
- `oj typecheck -b --noEmit`: passed. `git diff --check`: passed. Preview build log: **build OK**.
- Real headless Chromium with the Vite app and actual local Tesseract OCR, using synthetic bank images only:
  - Gallery file input filled holder, account, matching confirmation, IFSC and bank name.
  - Camera file input filled the same five fields.
  - Extracted `001234567890` retained its leading zeroes in both account fields.
  - Partial extraction, no-result behavior and manual completion are covered by component tests.
  - Manual account edit cleared confirmation; Continue stayed on Step 2 and showed `Account numbers do not match` below Confirm Account Number.
  - Matching corrected values reached the review step; Continue did not send OTP.
  - Skip for now reached the review step without bank values and did not send OTP.
  - No bank details were written to local storage in the signup tests.
  - During the browser flow, the only non-GET requests were the existing app-update and community-type reads; there were no bank-submission, Cashfree or OTP requests.
- Layout inspected at **320, 360, 375, 390 and 412 CSS px**: document width equaled viewport width and no input/button overflowed. Top and bottom actions were inspected at 320/390/412. At 390×500, the focused confirmation input scrolled fully into view; actions remain in normal document flow rather than overlapping the keyboard.
- Hindi and Telugu display text and layouts checked at 320 and 390 px with no horizontal overflow.
- Browser console errors: none.

## Reported `utils.ts` diagnostic

SOURCE: current `src/lib/utils.ts` has five lines containing only `cn(...inputs: ClassValue[])` and `twMerge(clsx(inputs))`; there is no line 8 or number-to-string assignment. The reported TS2322 was not reproduced. TypeScript and the preview build both pass, so the file was not changed speculatively.

## Not verified / outstanding

- Physical Android camera intent, gallery permission and native ML Kit execution require a phone/current Android build; browser camera-file testing is not a physical-camera claim.
- A real authenticated new-worker OTP registration and server/Cashfree beneficiary submission were not performed. Existing registration, optional-bank and submission contracts are covered by mocked regression tests.
- No production data, bank photo, OTP, payout schedule or settled payout record was changed.
