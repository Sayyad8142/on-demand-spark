# Preferred Cashfree Reverse Penny Drop — consolidated Worker report

## Implementation status

Prepared against Admin `81b11aed`, preserving Worker `9a804d4e` in repository history and extending its existing provider-bound implementation. The latest readable Admin snapshot `0d04f106` supplies the exact `CASHFREE-RPD-WORKER-HANDOFF-20261228.md`, copied unchanged as `ADMIN-HANDOFF.md`. This is file-level coordination through a read-only snapshot; no Admin code was changed. Hosted connectivity tests were not repeated, and no backend was recreated.

Actual OTP-authenticated onboarding now has two primary options: **Verify with UPI — recommended** and **Add Bank Account Manually**, including the existing passbook scanner. No Skip action, typed UPI ID, QR extraction, account number or IFSC is required in Reverse Penny Drop. The prior UPI-ID prototype remains available only through explicitly injected isolated review adapters, not the actual onboarding screen.

Cashfree is preferred when the existing independent Cashfree sandbox opt-in is approved. Backend capability remains authoritative; RazorpayX remains OFF in manual-release mode. The exact Admin81 contract does not provide a production Cashfree provider, so production was not enabled or represented as operational.

The UPI screen requires affirmative, unticked consent; creates through the authenticated existing endpoint; displays only returned Google Pay, PhonePe, Paytm, BHIM and generic UPI links; and uses only provider image QR bytes. The hosted handoff's line-wrapped Base64 correction is supported without generating payment data. Native return, foreground resume and reconnect only check the same session. Foreground status polling is bounded; no background payment creation occurs.

Masked bank confirmation displays holder, account mask, bank descriptor and IFSC. Name mismatches are immediately flagged in red and offer manual correction or manager-authorized review. Provider bank details are never edited locally. Only an explicit server-reviewed confirmed result may override a display mismatch, and final registration rechecks the same bank session/provider and review evidence. Sandbox remains non-registrable even after review.

Payment observed/unknown, bank confirmation and refund confirmation are shown as three separate rows. Return is not payment success. Refund is “not yet confirmed” unless the server supplies confirmed refund evidence. Pending, unknown, failed, rejected, cancelled and expired responses preserve safe status recovery. Cashfree has no new-attempt retry operation: an interrupted create can only be explicitly replayed with the original request UUID after a supported, ready, empty recovery; no new UUID or automatic payment is permitted.

Manual/passbook registration retains immediate mismatch checks, paste/copy confirmation, leading zeros, IFSC validation, local scanning and save_manual → confirm_manual → ID-only atomic complete. Valid manual registration remains independent of RPD readiness when Admin onboarding is operational. Synthetic verification cannot activate a real worker.

## Exact Admin dependencies

All verification calls use `worker-bank-verification` and existing mobile-OTP authentication, with `provider: "cashfree_secure_id_sandbox"`:

| Operation | Exact body |
| --- | --- |
| Capability/recovery | `{action:"current",provider}` |
| Start/replay | `{action:"create",provider,request_id:<same UUID>,consent_version:"rpd-consent-v1",consent:true}` |
| Reconciliation | `{action:"status",provider,session_id}` |
| Bank confirmation | `{action:"confirm",provider,session_id,confirm:true}` |

Starting requires boolean `verification_ready:true` and exact `verification_contract:"rpd-onboarding-ready-v1"`. Provider and session identity are pinned; an unknown result never switches providers. Responses are copied through masked allowlists; no credentials, full bank account or raw provider response is exposed or logged.

Existing `worker-bank-onboarding` prepare/current/save_manual/confirm_manual/complete and Admin-owned encryption/authorization remain unchanged. Cashfree needs the prepared RPD session/capability/reservation/reconciliation SQL and modules identified in the retained Admin81 manifest, plus `cashfree-secure-id-webhook`. Nothing in this Worker change installs these dependencies.

## Completed checks

- **221 affected tests passed in 14 suites**: 208 in 13 existing/new affected suites plus 13 new UI checks after correcting the isolated Capacitor mock. Includes 14 new QR/replay/name-evidence checks and 11 byte-exact Admin81 handler checks. No full regression suite or completed connectivity tests was repeated.
- Native simulations cover all four app links, exact URI launch, same-provider/session return reconciliation, uninstalled apps, QR fallback and expiry. These are mocked device boundaries, not physical Android certification.
- Running app passed at 1280×1800 and 360×800: two primary options, consent, provider QR, masked confirmation, separate evidence, sandbox registration denial, unavailable Cashfree → manual validation → simulated completion, and name mismatch in English/Hindi/Telugu. No horizontal overflow or browser runtime error observed.
- Build/typecheck OK after the last source change. Focused lint: zero errors; one existing warning in the unchanged payout-readiness effect.
- Independent security review: zero critical/high findings.
- `PRESERVED-SOURCE.json` records byte-identical OTP, manual/scanner, native-launcher/manifest, booking-action and payout-refresh sources relative to Worker9. No booking, wallet, earnings, payout, notification, provider credentials or production data changes.

All review bank values, QR codes and payment outcomes used for screenshots/tests are fictional synthetic fixtures. Review completion is not real registration.

## Remaining blockers — not repeated audits

1. **Admin production security gates remain open in the exact handoff:** encrypted bank master/privacy cutover, removal of app-role access to full bank columns, exact hosted originals/configuration capture and worker/bank trigger compatibility. The Worker changes do not close these shared-service gates.
2. **Approved installation:** prepared default-OFF SQL, verification/onboarding imports and Cashfree webhook must be installed by Admin after approval, binding the designated synthetic applicant. The handoff explicitly says nothing installed or deployed; successful provider connectivity is not proof these app-facing components are installed.
3. **Cashfree webhook certification:** register the Test webhook and verify the actual signature/key pair. Status polling remains the recovery authority; callbacks do not apply arbitrary bank details.
4. **Paid result/refund evidence:** the accepted hosted evidence proves authentication, CREATE/GET, CREATED, ₹1 intent, QR and all four app links. It does not prove paid SUCCESS bank retrieval, webhook delivery, reversal/refund behavior or physical Android handoff. No genuine transaction was initiated here.
5. **Live contract and activation:** Admin81 supports sandbox-only, with `sandbox_bank_not_registrable:true`. Genuine Cashfree onboarding needs a separately approved live provider/readiness/registration bridge, Cashfree activation, approved consent and written proxy geography/data-retention evidence. Never rename the sandbox provider or strip its markers to enable registration.
6. **Recovery/owner approval:** backup availability is recorded in the Admin handoff, but no restore rehearsal was authorized. Installation, physical sandbox tests and any later genuine ₹1 test need their own approval. Manual/passbook release does not depend on Cashfree or RazorpayX merchant activation.

Local switches were not changed: Cashfree sandbox remains OFF by default; manual onboarding needs its existing explicit opt-in and server acceptance. Production verification remains disabled.

## Prepared Android launch/return matrix

After approved Admin installation and authorized device access, use the designated sandbox account only:

| Case | Required result |
| --- | --- |
| Google Pay / PhonePe / Paytm / BHIM installed | Launch the exact returned provider URI; no reconstructed amount/payee/reference |
| App absent / launch rejected | Disabled or actionable failure notice; alternate supported app/provider QR/manual route |
| Return after pending/cancel/failure | Same-session status call only; no create/confirm or assumed payment/refund |
| App background/kill/reopen | Recover current; retain original UUID after uncertainty; never new automatic charge |
| Network loss during create | Check current; explicit same-UUID replay only after ready empty recovery; unknown session stays status-only |
| Expired QR/intent | Hide payment links; continue reconciliation; no assumption of no payment |
| Masked bank with name mismatch | Red warning, manual correction or server review; no local alteration |
| Sandbox confirmed/reviewed | Stay in Step 2; never genuine worker registration |
| Manual/passbook | Matching account/IFSC validation, backend candidate confirmation and atomic completion |

Physical Android checks are prepared, not executed. No APK was generated. No deployment, beneficiary creation, genuine payment, refund, dispatch timer or publication occurred. No GitHub PR was opened from this read-only cross-project environment; source changes are saved as a local Worker candidate for owner review.
