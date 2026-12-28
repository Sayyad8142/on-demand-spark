# Didi Now — final Cashfree NEFT implementation status

## Result and release boundary

The Worker application changes are implemented and tested as **10.0.20 (version code 120)**. The production web bundle was generated and exercised. **The complete coordinated financial release is not finished, deployed or activated.** No production migration, payout-setting change, real SMS, artificial booking, beneficiary creation or payment was performed from this Worker task.

This report does not request another policy approval. The owner’s final instruction is recorded and supersedes the old policies. The remaining blockers concern actual Admin-owned implementation/access, financial safety evidence and authorized Android signing—not policy choices.

## Worker changes completed

- Bank setup offers **Scan Bank Passbook**, **Enter Bank Details Manually**, and prominent **Skip for Now**. The exact approved reassurance includes “after approval.”
- Camera/gallery selection and existing local OCR remain; photos are not sent to AI or a verification provider. Extracted fields remain editable and require Save. Scanning is not ownership verification.
- Confirmation, pasted whitespace, leading zeros, malformed numbers, mismatches and IFSC validation are preserved. Letters are not silently stripped to manufacture an account number. There is no Razorpay IFSC-network dependency; manual bank-name entry remains available.
- Partially entered information stays in component memory when moving between bank choices. Skip asks before proceeding without saving entered information.
- OTP-first authentication, verified phone/session checks, duplicate-phone/account protections, service/community selection, existing worker eligibility and pending Admin approval remain. Legacy signup resume now enters the same authenticated onboarding journey instead of collecting UPI or provisioning a beneficiary.
- Fresh bank-free registration remains governed by the authenticated server’s `bank_required:false` and `not_registered` eligibility. Existing drafts use atomic completion; they never insert a second worker. Completion without bank must remain pending approval and payout-unready.
- Active UPI registration/editing, Penny Drop, Reverse Penny Drop and verification-payment controls were removed from real registration, Earnings and Bank Account Details. Historical verification modules are retained but are not mounted by these real screens. The client beneficiary export is retired and issues zero requests.
- Bank Account Details and Profile now present masked account data and the distinct Not Added / Details Submitted—Unverified / Invalid Details / Payout Restricted vocabulary. An existing genuine historical verification fact is not changed in storage.
- Bank saving requires explicit Admin `worker-bank-submission-v1` evidence, no beneficiary creation on save and no ownership verification on save, plus `can_edit:true`. This deliberately prevents a legacy bank endpoint from causing the premature provisioning identified in the audit. An incompatible backend does not become a successful save.
- Earnings show today/week/month/total earned values from the complete existing ledger reader. The final-policy card shows total unpaid, On Hold, Pending Payout, Processing, Paid, Failed and Restricted balances from disjoint authoritative categories.
- The five-step indicator uses the backend’s eligible completed-booking progression, not successful-transfer counts. It changes to “Daily payouts at 8 PM” after five, and never offers a fresh benefit to grandfathered workers. Inactive or missing final contracts do not advertise the new benefit.
- Add Bank Account is available from Earnings and Profile/Account. Successful bank submission refreshes shared bank/earning/payout reads; the client never performs held-earnings reassessment or financial execution.
- Existing payout history/detail readers remain intact, with original recorded provider/method, status, reference and UTR. Historical RazorpayX/UPI/IMPS records are not relabelled Cashfree NEFT.
- Affected messages and small-screen layouts support English, Hindi and Telugu.

## Exact Admin coordination

The first readable Admin snapshot was `0a0f8512`. A fresh checkout during implementation provided **`c9958e80`**, including the new Cashfree lifetime contract and implementation component.

The Worker adopted the **byte-identical Admin validator** from `src/lib/cashfreeLifetimeContract.ts`, SHA-256:

`56e35be642e6a0fce04864a2aec6d18df1806851dfbe4ee95ef81e02ad11dd9c`

The exact policy and worker schemas are reused, including `cohort:grandfathered`, nullable first-five fields, `transfer_method:neft`, inactive/null activation, and the separate `restricted` unpaid category. A display projection—not a payout engine—connects those fields to the Worker cards. Synthetic contract tests verify Worker/Admin category and cohort consistency without mixing ₹911 protected owner settlement or ₹7,681 historical reconciliation into issuable totals.

The Worker consumes `{contract_version,generated_at,policy,worker}` as additive `payout_policy` on the existing own-session payout reader. **Admin’s own-worker reader installation is still required.** The readable Admin candidate currently implements an overview consumer expecting an uninstalled `admin_get_cashfree_lifetime_overview`; it does not yet provide the complete installed Worker financial contract. The detailed interoperability contract is in `SHARED-CONTRACT.md`.

The single `worker-bank-onboarding` remains Admin-owned. Its existing prepare/current/save_manual/confirm_manual/complete request shapes are retained. No second endpoint, backend, ledger, beneficiary manager, scheduler, webhook or retry system was created in this Worker project.

## Admin changes visible in the latest snapshot

The Admin release report records these completed source changes:

- Final-policy Settings display separated from actual active server facts, with the old Razorpay configuration-test probe removed.
- Additive payout dashboard panel for disjoint balances, protection totals, cohorts, masked banks, progression, readiness, next cycle and confirmed references.
- Shared policy/worker validation contract.
- An **uninstalled, incomplete SQL component** for lifetime ordinals, worker transaction locks, replay, immutable activation/classification, strict IST cutoff, missing-bank deferral and protected next-cycle release.

Admin reports **59 disconnected tests** for its component and contract. Those tests were not repeated from Worker and are not represented as verified production integration. Admin explicitly states that the component is not wired into canonical accrual, registration, routing or scheduling and is not a complete installation package. The preserved report is `ADMIN-RELEASE-STATUS-c9958e80.md`.

This session can read Admin snapshots but **cannot edit, commit or push that project**. Shared database tools do not supply the missing deployed Edge source, recoverable encryption setup or a complete safe rebased financial release. Installing the incomplete component or a competing endpoint from Worker would violate the coordinated ownership/security requirements.

## Last-confirmed production facts

Read-only checks during this task confirmed:

| Fact | Evidence-backed status |
|---|---|
| Active configured payout provider | Cashfree |
| Configured bank transfer provider | Cashfree |
| Cashfree enabled | true |
| Configured Cashfree transfer method | `neft` |
| RazorpayX enabled | false |
| Provider fallback | false |
| Automatic payout setting | true; unchanged |
| Existing instant limit | **10**, not the new five-lifetime policy |
| Existing settlement time | `20:00:00` IST |
| Existing daily scheduler | job 58, `imps-daily-send-2000ist`, active, `30 14 * * *` UTC |
| UPI live execution | false |
| Legacy UPI collection flag | **true**, still requiring Admin disablement |
| New policy identifier/activation timestamp | No value recorded by this implementation; new lifetime policy not activated |
| Raw bank-column privileges | Last checked: anon/authenticated retain effective SELECT, subject to RLS; cutover incomplete |
| Worker database migrations applied | **None** |
| Worker/backend production deployment | **None** |

A configured provider/method is not certification of the deployed payout sender’s credentials, merchant account, API authentication, supported version, funding or webhook behavior. Earlier successful RPD connectivity does not establish payout transport readiness.

Existing-worker timing/counters and historical financial records were not changed. Owner-specified protected ₹911 and unresolved ₹7,681 were not released, rewritten or migrated. No unrelated dispatch timer, assignment/cancellation/OTP provider/score/pricing/commission setting was modified.

## Verification completed

- **189 affected tests passed across 16 suites**, covering optional registration, server-policy denial, verified-phone/session safety, duplicate protection, existing login, wrong/expired OTP, draft recovery, manual/scanned confirmation, leading zeros, copy/paste matching, invalid IFSC, no auto-save, failed-save recovery, repeated taps, safe-bank capability, synthetic rejection, lifetime progression display, fifth-booking semantics, grandfathering, disjoint/restricted balances and exact Admin-contract parity.
- Original completed Cashfree/RPD connectivity and full regression suites were not repeated.
- Current build log: **build OK** after the last source/test changes.
- Focused final lint: **zero errors, zero warnings** for the checked final integration files.
- Production bundle: **Vite build passed**, 120 files, 3,975,710 unpacked bytes. No app secrets were embedded; only the app’s existing public browser connection configuration is used.
- Browser checks passed against both the live development application and the **compiled production bundle**, at 1280×1800, 394×674 and 360×800. All three languages show Scan / Manual / Skip and server progress without horizontal overflow; each width exercised validation, leading-zero confirmation, masked manual-candidate completion and explicit Skip using disconnected synthetic adapters. No real SMS, registration, booking or provider requests were made by these review journeys.
- Independent review of the earlier Worker integration snapshot reported **0 critical / 0 high** findings. Later exact Admin-schema adoption and minimal type correction were verified by the affected tests/build, not a second independent review.
- Physical Android camera/gallery, installed-app login/upgrade, genuine hosted registration and real Worker/Admin account consistency were **not** exercised. No real-money tests were performed.

The 189 Worker tests do not certify all 53 backend acceptance scenarios from the master order. Atomic live accrual/reservation, full multi-connection races, sender failures/funding, scheduler replay and webhook/provider-finality tests belong to the incomplete Admin financial integration and remain release gates.

## Remaining genuine release blockers

1. **Admin’s coherent financial installation is incomplete.** It must integrate the lifetime component with actual hosted canonical registration/accrual/reassessment, immutable cohort enrollment, bank-dependent holds, daily membership/cutoff/recovery, all new-issuance/beneficiary boundaries, reconciliation and backward-compatible Worker readers. The existing ten-slot policy must coexist only for grandfathered workers; new workers must use lifetime ordinals. The obsolete UPI collection flag must not remain active.
2. **Secure bank cutover and recoverable keys are not ready.** Admin reports missing prepared private-encryption/fingerprint key provisioning and versioned recovery evidence. Its existing bank readers/writers/provider destinations must migrate before raw client privileges are removed. The new bank submission must not provision beneficiaries, mark ownership verified or initiate bulk transfers. This task did not invent keys or alter raw access prematurely.
3. **Hosted sender and recovery safety evidence is unavailable.** Admin records no bound management credential for obtaining deployed Edge originals/configuration, no freshly verified backup/recovery certification, and no authenticated payment-free certification of actual Cashfree payout sender/merchant/auth/webhook compatibility. Repository source and RPD tests cannot replace that evidence.
4. **Signed Android installation is unavailable here.** No `android/keystore.properties` or `DIDI_KEYSTORE_FILE` signing configuration was present; this environment also has no configured Java/Android SDK or physical device. The highest Play version code is not verified. Candidate version 120 is not claimed to be Play-admissible. No replacement debug signing key, APK or AAB was substituted.
5. **Publishing access is unavailable in this outside-editor session.** Production publication controls require the Lovable editor. Even with publication access, publishing before the above Admin safety gates would not constitute a safe coordinated release.

No additional policy decision is requested. The approved policy remains the target; source implementation and safe compatibility work are complete on Worker, while these specific dependencies prevent honest full-release or activation claims.

## Installation artifact and recovery

`Didi-Now-Worker-10.0.20-Web-Bundle.zip` contains the built web payload, version metadata and compatibility notes. **It is not an Android APK and is not an instruction to publish over the current production app.** It can be consumed by the existing authorized release process only after compatible Admin installation and acceptance.

No database rollback is required for this Worker task because no migration or financial state change occurred. Preserve the pre-release application revision for an app-only rollback. A coordinated future financial rollback must contain only new issuance while retaining callbacks, reconciliation, cohort timestamps, ordinals, original earning/booking IDs, claims, destination versions and provider references; it must not restore an old database snapshot over later transactions. Admin’s complete containment operation is still part of its release dependency, not something supplied by this web bundle.
