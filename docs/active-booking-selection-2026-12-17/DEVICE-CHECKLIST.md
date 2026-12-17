# Final Android selection release checklist

All physical items below remain PENDING. Use two authorized isolated worker accounts, Admin-created test offers and dedicated low-end Android devices. Never create unintended customer bookings or financial transactions. Continue the full checklist in `docs/reliability-hardening-2026-12-16/DEVICE-CHECKLIST.md`; its old selection limitation is superseded by this correction, not its other pending checks.

- [ ] One ongoing job: correct card and exact booking Start/Completion routes.
- [ ] Ongoing + newer future schedule: ongoing remains visible; future in upcoming section.
- [ ] Only multiple future schedules: no active card; upcoming section remains available.
- [ ] Ongoing + new eligible assignment: ongoing remains selected; no acceptance/dispatch change.
- [ ] Two unexpected started jobs: deterministic selected job, warning lists both IDs; support opens; Admin investigates without auto-completion/cancellation.
- [ ] Equal creation timestamps/statuses: same UUID tie-break after reopening and resume.
- [ ] Completion/cancellation/status/reassignment: confirmed state reveals next eligible job; no false alarm lock release or duplicate alarm.
- [ ] Process-death reopen, foreground/background, weak/offline/restored connection and refreshed auth: existing finite recovery, no duplicate bookings subscriptions.
- [ ] Old hosted RPC, missing RPC, refusal and network failure: safe own-worker fallback or honest retry error, never another worker or OTP.
- [ ] A → B while HTTP/upcoming requests pending: no old card, warning, IDs or upcoming rows from A.
- [ ] Business IST and phone outside IST: identical display-window boundary; existing notification/accept timers unchanged.
- [ ] en/hi/te warning/support/upcoming and offline language assets.
- [ ] Physical FCM, Accept/Reject, Start/End OTP, availability, bank/earnings read paths and update safeguards as existing full matrix.
- [ ] Confirm highest Play versionCode across every track/draft. Candidate 10.0.10 (110) remains provisional.
- [ ] Existing upload-key signing, full Gradle/native build and signed APK/AAB inspection.

Stop further optimization. No publication, Mandatory Update activation or production SQL execution without separate approval.
