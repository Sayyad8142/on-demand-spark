# Physical Android verification — all pending

Use only isolated approved workers/customer accounts and test offers. Do not create unintended customer bookings or financial transactions.

- Both Start and End: correct first attempt; wrong 1–4 with actual remaining attempts; fifth locks; correct during lock refused; countdown continues; READY read after five minutes enables manual verification without automatically sending held input.
- Wrong 6–9 and tenth permanent lock; correct after an hour still refused; support dialer opens the existing number.
- Close/kill app, restart phone, logout/login/reinstall during lock; status restored from server and counters unchanged. Switch two workers during stalled requests; no cross-account lock/status/action leakage.
- Reassignment and OTP reissue retain maximum; prior worker refused; expiry unchanged; independent reasoned Admin reset and previous-count audit; reset never starts/completes the booking.
- Disable network before request, after commit before answer, during status refresh and at countdown zero; duplicate taps/retries after three seconds; resume/online/auth-refresh recovery; no additional wrong guess for one request id.
- English/Hindi/Telugu on a small phone, keyboard visibility, offline cached-language switch, live countdown after background/resume.
- Existing installed Worker with old Start/End calls; updated Worker with old server, staged server and after rollback. Old UI wording may remain, server rules must match.
- Verify FCM/alarm/Accept/Reject/availability/Start-before-End/earnings/payouts/Mandatory Update regressions with isolated bookings; no scoring, pricing or dispatch changes expected.
- Existing upload-key signing, full Android SDK compilation, Play highest uploaded versionCode verification remain pending. Candidate metadata stays 10.0.10 (110), provisional. Nothing published; no Mandatory Update activation.
