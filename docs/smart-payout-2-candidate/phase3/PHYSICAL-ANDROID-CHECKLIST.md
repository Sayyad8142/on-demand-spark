# Didi Payout Preview — owner physical Android checklist

Use only the isolated debug APK, labelled **Didi Payout Preview**, package `app.didisnow.worker.smartpayoutcandidate`, version 10.0.11 (111). It installs beside the real app. Do not uninstall or clear the production Worker app. No login, production RPC, real payout, Firebase provider registration, beneficiary creation or passbook submission is part of this test.

## Preparation and result record

Use a spare Android phone or owner-controlled test device. Record Android version, manufacturer, screen size, app version, language, scenario, expected/actual result, screenshot and pass/fail. Do not include real bank information, tokens, account identifiers or customer details. Use a paper/fake passbook with invented holder/account and a valid public IFSC for branch metadata only. Stay within the preview; no production preferences are written.

## 1 Camera and Gallery

Open Payment registration → bank. Scanner stays above fields; Camera and Gallery visible. Deny camera permission once and confirm readable recovery/manual entry. Enable and retry. Photograph only the fake passbook; test rotation, partial/blurred reading and manual corrections. Gallery: select that same fake document, cancel a selection and retry. Confirm fields are not provider-verified, account confirmation remains manual, typing overrides OCR, and no image is uploaded. The Save action is a local preview only; valid input reports not submitted and clears sensitive account input. Skip always returns to recorded-earnings/no-method view without blocking work. Remove fake files after testing.

## 2 English/Hindi/Telugu speaker

For completed-0, completed-2, completed-3, completed-10, bank-review-upi-preserved and payment-pending_approval: select each language, tap speaker, verify installed voice and readable fallback if voice unavailable. No autoplay on entry or language selection. Repeat tap stops. Navigation/back/background stops. Correct counts: 3/1 instant opportunities, 7 before weekly at count 3, no instant claim at 10. Approval-pending is separate from the global processing balance. Do not claim translated Android voices passed from browser mocks.

## 3 Audio focus and booking priority

The isolated APK intentionally disables real FCM/booking services. Do not send a real offer to test it. First test focus with a harmless system alarm or other audio on the spare device: speaker must not overwrite the alarm/channel configuration. Exact native booking-alert audio focus needs an owner-controlled synthetic native alert harness; no harness or real booking is added here. Browser/unit checks dispatch synthetic bookingAccepted/startOtpPending/bookingAlertReceived events and confirm guidance stops; these do not certify native audio focus. Record this check as NOT RUN until that harness is available.

## 4 Android back and lifecycle

From signup/bookings/history, Android Back returns to earnings. From earnings Back minimizes the preview, never opens or changes the real Worker app. Reopen, background, lock/unlock, rotate and check no speech starts automatically. Existing app icon, preferences, bank details and notifications remain unchanged.

## 5 Small screen

At a small phone width (~320/360 CSS px), check en/hi/te labels, long UUID wrapping, amount visibility, ten progress segments, speaker access, scrolling, bank upgrade, Camera/Gallery and expanded membership. Check 3/10 boundaries, no filled segment implies money paid, actual status separately displayed.

## 6 Countdown and expiry

Use **future-approved-scheduled-spec-only**, the only all-authorized Admin synthetic specification. It uses fixed server sample time, not the phone clock; countdown is not live settlement. Record time, switch away and back before two minutes: countdown must not jump backward. At the two-minute server lease, preview refreshes then shows expired contract, never paid or an invented new time. Change sample account for a fresh independent synthetic lease. Inactive fixtures show no normal countdown. Approved retry is labelled separately. Do not modify inactive flags to manufacture timers.

## 7 Offline and error

Open Test controls → Simulate network failure. Error and Try again appear; retry remains an error until Restore sample service. Switch phone offline: readable connection message, no zeros fabricated; reconnect recovers. No payment request is made. Capture message without real identifiers.

## 8 Account switching

Use Switch sample account. Only sample-a/sample-b labels are used; no genuine account login. Earlier query view must disappear, speech must stop, fixture clocks/cache remain independent. Confirm no production language/preference changes. Actual two-worker session-key isolation needs later authorized staging; do not label this simulation as proof.

## 9 History and bank upgrade

payment-paid/payment-failed/payment-returned/payment-manually_settled/cancelled-unsent-original: expand exact members and amounts. Manual is not a bank transfer; prior inactive allocation remains visibly inactive; returned is not successful money. paginated-membership-off-booking-page: exact member remains visible without fabricating original classification or continuation page. bank-upgrade-original-classification: original Instant plan remains; updated Daily bank route shown; no old Saturday countdown appears.

Mixed daily+weekly Saturday and original-weekly→daily bank scenarios require the additional authoritative Admin fixtures listed in COMPATIBILITY.md. Record NOT RUN until provided; never edit an inactive response or invent transfer membership to pass.

## Acceptance gate

GO for synthetic isolated device testing only. NO-GO for production adoption, UPI collection/execution, real passbook submission, migrations, provider activation or publication. Report each failure with device/version/scenario/language and redacted screenshot; leave real work and existing payments untouched.
