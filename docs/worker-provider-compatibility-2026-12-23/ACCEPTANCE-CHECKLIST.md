# Controlled Android and production release checklist

## Package safety
- Debug-only `app.didisnow.worker`, Didi Now Partner, current version 10.0.12 (112); not a release/upload-key package.
- Native booking, push, OTP and local scanner source remains unchanged. Debug signing alone does not isolate the backend.
- Use a dedicated device and an owner-authorized controlled/staging account. Do not replace a worker's production installation merely to test.
- Do not run genuine completion, payouts, beneficiary creation or held-fund release as an unapproved test.

## Physical Android — NOT RUN until devices are supplied
- Android 13/14/15/16, low-memory handset; cold start, resume, restart and offline recovery.
- Existing login; second-account logout/switch with no previous bank/earning/history visible.
- New bank-only, UPI-only, combined and Skip registration; correct verified phone, explicit UPI save, save-only retry. Never repeat registration for failed UPI confirmation.
- Bank editor blank raw account/confirmation, leading zeros, mismatch, double tap, backend edit lock; restart/network interruption requires server readback, not an assumed save.
- Local Camera/Gallery OCR with fake passbook; partial/unreadable digits and manual corrections, no remote image upload, no ownership-verification claim.
- Bank submitted/registering/failed/ready; current versus historical destination when bank changes during an in-flight payment.
- Current Cashfree NEFT and historical Cashfree IMPS; synthetic future RazorpayX IMPS plus historical RazorpayX. Requested versus confirmed method and genuine UTR.
- Paid requires confirmed backend state/date; unknown, failed, reversed, processing and held never claim success.
- Profile/Earnings failed-transfer earning retention, IST periods, full-history pagination; incomplete reads do not report false zero/partial total.
- Pending/processing separate; held/failed overlap explanation. UPI execution OFF shows exact safe-earnings notice without date/countdown.
- English/Hindi/Telugu immediate switching, reload; speaker tap-only, stop/background/language/account change and yielding to booking/OTP audio.
- Synthetic payout notification opens existing history from foreground/background/cold start, without duplicate financial requests. Existing booking Accept/Reject/start/end, popup and alarms must pass.

## Separate production gates — NO-GO until satisfied
- Admin approves additive bank rail/provider-neutral execution contract and canonical reader parity.
- Server provider-ID write protection and bank-destination version validation installed/verified with explicit approval.
- Hosted legacy endpoints backed up and separately retired; current OPTIONS only proves reachability.
- Exclusive 30-day primary routing approved at every preparation/claim/send path; Cashfree reconciles old payments and is explicit backup only. Exact activation dates/expiry behavior approved.
- In-flight/claimed/uncertain/paid transfers frozen to original provider/destination; never duplicated, replayed or rerouted.
- Existing ten-per-day and daily 20:00 IST preserved; no lifetime/weekly/Smart/UPI activation or commission change.
- Financial/provider capacity, ownership/compliance, cost reconciliation and oldest-installed-app tests completed by Admin.
- Full offline, compiled preview and physical matrix accepted; debug package differs from release signing.
- Play highest version/build and original upload-key signing verified; any publication/production APK distribution requires separate owner approval.
