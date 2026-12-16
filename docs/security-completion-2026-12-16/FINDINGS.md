# Current 22-finding tracker

No finding was ignored or dismissed. Scanner presence/absence alone is not resolution. The original 51-row tracker is retained in security-phase1; the overrides below are authoritative as of this continuation.

| Finding | Level | Classification |
|---|---|---|
| Anyone can read every record in flats | error | Confirmed exposure; Stage B blocked by User releases/old-app retirement |
| Anyone can see the phone numbers in app_config | error | Confirmed exposure; Stage B blocked by User releases/old-app retirement |
| Caller input shapes the commands admin_set_payout_programme runs | warn | Guarded Admin-only dynamic SQL; no injection demonstrated; payout code unchanged |
| Anyone can read every record in app_bundles | warn | Intentional published content/update or operating metadata; no mutation/private-personal-data exploit demonstrated; internal/draft audience discipline remains |
| Anyone can add any record to contact_leads | warn | Intentional write-only public submission; no public read; abuse hardening distinct |
| Anyone can read every record in settings | warn | Intentional published content/update or operating metadata; no mutation/private-personal-data exploit demonstrated; internal/draft audience discipline remains |
| Anyone can add any record to leads | warn | Intentional write-only public submission; no public read; abuse hardening distinct |
| Anyone can add any record to callback_requests | warn | Intentional write-only public submission; no public read; abuse hardening distinct |
| Anyone can read every record in banners | warn | Intentional published content/update or operating metadata; no mutation/private-personal-data exploit demonstrated; internal/draft audience discipline remains |
| Anyone can add any record to faq_feedback | warn | Intentional write-only public submission; no public read; abuse hardening distinct |
| People can choose a password that is already leaked | info | Dashboard security hardening; manual action, plan-dependent |
| Anyone can read every record in app_update_configs | info | Intentional published content/update or operating metadata; no mutation/private-personal-data exploit demonstrated; internal/draft audience discipline remains |
| Anyone can read every record in testimonials | info | Intentional published content/update or operating metadata; no mutation/private-personal-data exploit demonstrated; internal/draft audience discipline remains |
| A rule lets anyone list files in app-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in worker-photos | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in ota-bundles | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in app-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets whoever signs up list files in legal-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in worker-upi-qr | info | Confirmed public legacy images; signed-image integration/release blocked |
| A rule lets anyone list files in app-pdfs and legal-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in app-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |
| A rule lets anyone list files in app-pdfs | info | Public-document/profile/released-artifact audience; duplicate listing notices retained, audience review not proof of exploit |

## Overrides to the historical 51-finding table

- Original #05–25 search paths: fixed in production by 010; no unresolved missing path remains.
- #26/#35/#41 operational config reads: fixed by 011; values/processing unchanged.
- #03/#31/#36/#40 and A01: quiz/templates/FAQ/ingestion/lesson targeting already deployed and independently verified in prior reports.
- E01/E02/E03/E05: Admin-token, diagnostic, leaderboard and QR-upload authentication already secured; diagnostic offer attribution and direct diagnostic policy additionally corrected in this run.
- E04 dispatch source gate: Admin-owned hosted-source reconciliation/session verification remains unresolved, not dismissed.
- E06 paid-base trust: service-role-only boundary; no anonymous RPC exploit. Current User source has server validators and committed quotes. Admin customer-wallet-booking lacks a fresh calculator; prepared guard/handoff is NOT a deployed funds correction.
- E07 repair_worker_push_health: anonymous and authenticated EXECUTE both false live; server ownership integration remains to be verified by Admin. No public cross-worker exploit established.
- Original 255 security advisories now 185; original 622 performance advisories now 595 (32 FK indexes, 160 initplans, 400 overlapping-policy notices, 3 duplicate-index notices in 1 constraint-backed group). These are advisory counts, not confirmed vulnerabilities.
- 24 deny-all tables are not to be made permissive. Two extensions in public, 13 anonymous and 142 authenticated definer routines require individual guarded-contract review rather than unsafe bulk changes. Aggregate availability materialized view exposes community/service/hour totals, not worker identities. No blanket revocation applied.
