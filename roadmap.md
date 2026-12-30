# Final cleanup, size reduction and Android build programme

- [x] Size audit: tracked source 23.63 MiB / 2,618 files; ~50 MB shown = tracked files + ~10.3 MB preview cache + type-check caches + per-file disk rounding.
- [x] Archive (hash-verified, owner Files) and remove 897 historical docs, 124 committed generated Android web-copy files, 11 unused images, 6 unused Android resources, 31 unused code files; remove 15 unused packages (incl. location/device/file-system/iOS shell).
- [x] Recognise the installed server refusals: registration "verify again" and bank-verification-required when switching ON (en/hi/te), with tests.
- [x] Evaluate the archive-tool advisory fix: forced upgrade extracts correctly but the project's own tooling guard rejects an out-of-range version; kept supported version, advisories remain development-only.
- [x] Final checks: 3,517 web tests, 195 native tests, six native rule scripts, fresh unsigned ARM64/ARMv7/universal/AAB candidates in three variants; published and verified live marker a6278ac2 at partner.didisnow.com.
- [ ] Admin: forward the bank-gate refusal code from the availability endpoint; verify old-session denial, same-number registration with a new worker ID and notification isolation with real authorized sessions before archive activation.
- [ ] Native release owner: existing upload key, confirmed highest Play version code, Windows signed build and physical-device checklist.
- [ ] Repository owner: add generated-output ignore entries and delete the two stale duplicate lockfiles (platform-managed files cannot be edited here).
