# Actual Didi Now Partner — owner acceptance checklist

This is the actual Worker App package, not Didi Payout Preview. Use an authorized test phone. All automated account/earnings screenshots use intercepted synthetic APIs, not genuine worker activity.

## Before installing

- Confirm the phone has no active work or unacknowledged booking. Do not uninstall the real Worker App to bypass a signing mismatch.
- The supplied APK is debug-signed, package `app.didisnow.worker`, local candidate 10.0.12 (112). It cannot update a Play/release-signed installation unless signatures match. Use a dedicated authorized test phone; the normal native app retains its real server/FCM configuration.
- A release-signed update needs the owner's existing signing setup in a secure local build environment. The highest version code uploaded across all Play tracks is not available here; 112 is only the next local source candidate, not certified Play upload eligibility.
- No install, genuine signup, payment, notification, beneficiary registration, release or publication is authorized by this checklist.

## Physical Android — NOT RUN

1. On a dedicated authorized phone, check the actual name, package and installed build. Keep the separate Didi Payout Preview independent.
2. Use a fake passbook for Camera and Gallery; deny permission, return from Settings and retry; independently correct account/IFSC fields. Never submit real passbooks as a test.
3. Check signup with valid/invalid/empty UPI, bank only, bank plus UPI and Skip. When collection cannot be confirmed, UPI submission must not be claimed; bank/Skip stay available.
4. Check OTP phone/account boundaries; refresh during OTP must ask for lost private input rather than silently omit it. Logout/account change must clear all entered identifiers.
5. With a separately approved genuine signup, confirm pending Admin approval and OFF availability remain unchanged. Explicit UPI save success is not provider verification. If confirmation fails, retry only Save UPI ID in Payment Details; no second registration.
6. Check Earnings/Payment Details using the authorized worker's real readers: pending and held totals are copied, not added together. No future date/countdown for unavailable UPI. Historical failed/paid/processing items retain their original states.
7. Tap the speaker in English, Hindi and Telugu. Stop by tapping again, navigating, backgrounding, or receiving an already-authorized booking alert. Do not send a booking solely for testing audio. Physical audio-focus behavior remains unverified.
8. Check the bank-update action, existing edit restrictions, Cancel, Camera/Gallery and manual entry on 320/360-width devices, Android Back and background/resume.
9. Observe only naturally occurring, separately authorized bank-upgrade and Cashfree outcomes. Confirm ten-instant counters and daily 20:00 IST remain server-owned. Do not initiate a test payment, beneficiary, retry, hold release or uncertain-payment reroute.
10. Test offline/reconnect and switching authorized accounts. No stale saved-ID success or another worker's amounts may appear.

## Release boundary

GO for source review and controlled synthetic/debug acceptance. Physical Android and genuine Worker signup/completion/bank-upgrade acceptance are NOT RUN. UPI execution, held-fund release, full Smart Payout 2.0 and Google Play publication remain NO-GO pending separate owner authorization.
