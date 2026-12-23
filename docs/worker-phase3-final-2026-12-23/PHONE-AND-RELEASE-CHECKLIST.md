# Combined debug115 physical Android acceptance and release checklist

All physical scenarios: NOT RUN. ADB has no device. Automated browser, Vitest and JVM checks must not be entered as physical PASS.

## Safety gate
Use a dedicated spare phone; record model/Android/WebView, checksum, certificate and package. The debug APK retains production connections. Debug signing does not isolate financial actions. Do not install over an active worker's release installation. Do not log in without authorization: login can update heartbeat/token state. No real registration, bank/UPI save, beneficiary creation, booking acceptance/completion, notification send or payment is approved.
Use an owner-approved isolated backend/native Firebase harness with two fictional workers and fictional documents, or mark mutation tests BLOCKED. Browser fixtures are not embedded in the APK.

## Exact scenarios (isolated only)
1. Login A, open Profile/Earnings/history; log out and switch B during a delayed A response. No A money/profile/destination survives. Restart each account.
2. New registration: Skip, bank-only, UPI-only and both; permission ON/OFF/missing; explicit UPI save success/failure and save-only retry. Bank remains optional for work.
3. Local Gallery/Camera scan of fictional full/partial/unreadable passbook, denied permission and manual edits during slow scan. No document upload or sensitive log. Submit fake bank update, pending/failed/ready/locked outcomes and double tap/network loss. No provider-object creation.
4. Canonical fixture: all_time_paise 108001, today 10001, week 25001, month 50001, revision 4, generated_at 2026-12-23T08:00:00Z. Expected rupees 1080.01/100.01/250.01/500.01. Profile/Earnings agree. One summary RPC, no all-history aggregation. Visible history still pages.
5. Update revision 4→5; refuse older revision or earlier same-revision timestamp. Missing reader PGRST202/42883 uses complete legacy ledger; 42501/malformed/offline must not paginate as fallback or show false zero. Restart fetches fresh state.
6. Failed and held earning rows remain earned; reversed ledger excluded; successful same-provider retry does not create new earning. Pending/processing/failed/held are not added into earned totals. Held/failed subsets of pending are explained.
7. Cashfree NEFT current; Cashfree IMPS historical; RazorpayX IMPS synthetic current/history; unknown/conflicting provider; requested vs confirmed transfer method; genuine bank UTR only for confirmed payment. Unknown/reversed/failed/processing never becomes Paid. Bank edit cannot change historical or in-flight destination. No routing request occurs.
8. UPI-only hold guidance and tap speaker in en/hi/te; no execution/date/countdown. Speech yields to booking/OTP and stops on navigation/background/account change.
9. Force update: initial X disabled; bar runs exactly three seconds; then X enabled, Update Now unchanged. Dismiss once per foreground session; repeated refresh/active events do not reopen; background→foreground or cold restart starts new countdown. Incoming isolated offer/active job/OTP takes priority.
10. Isolated foreground/background/cold-start instant/scheduled notification, optional overlay and tray; Accept/Reject/expired offer/network retry; ongoing/Start/End resume with fake OTP RPC. No change to availability, commission, eligibility, ten-per-day allowance or server daily 8 PM policy.
11. Repeat key states in English/Hindi/Telugu, offline restart, reconnect, and pending/failed/paid presentation. Capture masked screens and sanitized results.

## Release approval gates
- [ ] Admin installed reader conforms to final c14c667a generated_at contract and authentic account/revision reconciliation passes.
- [ ] Dedicated phone scenarios above and oldest supported actual APK tested, with fixture/isolation evidence.
- [ ] Separate owner approval for hosted legacy retirement, backup and safe rollback (original package unchanged).
- [ ] Separate approved provider activation/security/destination/retry/funding checks in Admin project; no financial activation in this Worker task.
- [ ] Confirm Play maximum build and owner's release signing before any future release; this APK is debug only.
- [ ] Explicit production publication approval. Nothing is published or deployed here.
