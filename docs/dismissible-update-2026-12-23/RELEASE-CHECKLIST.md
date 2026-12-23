# Production release checklist — hold for owner approval

- [ ] Full regression and newest build checks pass; debug package/signature/source verification complete.
- [ ] Dedicated phone confirms countdown, X, foreground session/reopen and EN/HI/TE.
- [ ] Isolated instant/scheduled delivery, accept/reject, resume, OTP completion, background/tray/overlay pass.
- [ ] Isolated account switching and offline/restart pass without availability/earnings changes.
- [ ] Admin verifies all actual deployed dispatch/heartbeat/sender paths have no inappropriate version-only exclusion and confirms supported backend compatibility.
- [ ] Oldest supported actual APK is inventoried/tested; no claim server settings can add the X to it.
- [ ] Official store maximum build and existing release signing key confirmed; debug113 is not a production release version approval.
- [ ] Production-safe native build prepared with approved release version/key; test debug certificate is never used for production.
- [ ] Owner separately approves publication and any update configuration change; neither is included here.

Do not use real payouts, beneficiaries, real bank changes or real booking completion for unapproved device testing. Smart Payout remains inactive; UPI execution remains disabled. No database, Edge function or provider deployment belongs to this update package.
