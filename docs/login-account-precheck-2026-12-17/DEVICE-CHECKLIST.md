# Physical Android verification checklist — login eligibility

Status: PENDING. Complete only after the owner approves and installs the additive SQL contract. Use authorized test numbers and isolated test accounts; do not send repeated SMS to real workers or alter worker/booking/payment records for convenience.

## Build and installation
- [ ] Confirm Google Play's highest accepted versionCode across every track before selecting a release code.
- [ ] Build the final synchronized bundle on the release Mac with the private signing key supplied outside the repository.
- [ ] Install that exact signed APK/AAB-derived build on a physical Android device; record model, Android version, app version and build.
- [ ] Confirm the package remains `app.didisnow.worker`, the launcher name remains Didi Now Partner, and Firebase is used for FCM only.

## Initial sign-in and resend
- [ ] Eligible registered test worker: one server eligibility answer precedes one Supabase OTP request; the real provider log confirms one SMS; verification rechecks eligibility before native token storage and opens Home.
- [ ] Unregistered authorized test number: no Supabase OTP request and no provider SMS; Create new account opens automatically with the same phone prefilled, one informational message and no red toast.
- [ ] Restricted test worker: no OTP and the support action is shown; existing Admin restrictions remain authoritative.
- [ ] Invalid phone: no eligibility request and no OTP.
- [ ] Airplane mode, interrupted connection and server stall: one bounded “Unable to check your account” inline message with Retry, never “Account not registered,” no duplicate toast and zero OTP.
- [ ] Rapid Send OTP taps: one eligibility request and at most one OTP.
- [ ] After the real 30-second resend gate, eligible resend repeats the server check before one OTP; refused/failed resend sends none.
- [ ] Back, Change Phone Number, app background/foreground and process dismissal during a pending check cannot produce a late OTP.
- [ ] Restrict the test worker after OTP is sent: post-verification recheck refuses Home, clears only the rejected device's session and preserves other installed sessions.
- [ ] If the post-verification recheck returns not registered, the rejected session is cleared and Auth restores prefilled Create new account with the same informational message and no duplicate toast.
- [ ] SMS Retriever autofill and manual six-digit entry both reach the same post-verification check; no OTP value appears in logs.

## Signup and existing sessions
- [ ] New authorized signup number follows the unchanged signup OTP, registration and working-hours flow without calling the login precheck.
- [ ] Existing authenticated worker cold/warm starts do not invoke either new login function and retain their session.
- [ ] Guest and demo reviewer paths remain unchanged.
- [ ] Account switching with pending requests cannot restore the previous account's identity or native token.

## Regression observations
- [ ] No unexpected booking offer, dispatch, availability, Start OTP, End OTP, earnings, payout or scoring request/behavior changes during these checks.
- [ ] Direct Supabase `/auth/v1/otp` calls are outside the Android UI gate; verify worker/data authorization separately. Blocking direct provider SMS requests requires a separately approved Supabase Auth hook/provider change.

Record evidence and any failure in the final report. Passing browser, mocked-native or JVM tests does not check off these physical-device items.
