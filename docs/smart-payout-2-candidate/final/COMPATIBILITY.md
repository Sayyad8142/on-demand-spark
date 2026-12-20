# Final contract compatibility and acceptance freeze

## Exact package adopted

Owner-identified Admin candidate: **7e8378a4**. Verified attached archive: **Smart-Payout-Phase4-Handoff-20261220_1.zip**, delivery version **phase4-20261220.1**. All **200 package payload hashes** match MANIFEST.json and SHA256SUMS. Archive checksum is recorded in PROVENANCE.json.

The package itself identifies Admin base **70d1e5f4** and the inspected Worker snapshot **8ab8d340**. Those are upstream reference metadata, not proof of the owner-identified final commit. This Worker adoption starts from **456855a6** and uses the final package bytes, not the older Worker reference files.

Frozen financial authority remains **smart-payout-worker-v2**, policy **smart_booking_v2**, canonical **get_my_smart_payout_contract()**. No alternate API, financial schema, provider integration or production call was introduced. The existing shared financial validator remains byte-identical after its already-approved Zod import alias.

## Before and after

| Requested scenario | Previous candidate | Final closure outcome |
|---|---|---|
| Original 37 fixtures | Adopted unchanged | Preserved byte-for-byte, including OFF flags |
| Additional 19 active synthetic fixtures | Adopted unchanged | Preserved byte-for-byte; never production permission |
| Populated booking continuation | Missing coherent populated family | Exact new first + second response: 1 → 3 bookings |
| Populated payment continuation | Missing populated page | Same second response: 1 → 2 payments; ₹537 global paid total stays fixed |
| Continuation aliases | Not supplied | Both names contain the same combined response; merge either once, replay rejected |
| Weekly original → daily bank with time | Earlier example original instant, no processing time | New unsent original weekly obligation uses bank_daily at 20 Dec 20:00 IST |
| Claimed/unknown UPI counterparts | Not in timed upgrade example | Retain UPI routes, exact membership, no invented countdown; contextual synthetic destination versions stay original |
| Combined Saturday daily + weekly | Earlier synthetic example available | Exact closure: booking 10 daily, booking 11 weekly, one ₹358 payment, 26 Dec 20:00 IST |
| Changed revision | Reject | Exact closure rejects whole continuation |
| Account switching | Reject | Exact closure/context and stale-session tests reject |
| Expired responses | Reject; no lease renewal | Exact 120,000-ms context and compiled refetch check reject |
| UTR/reference | Honest unavailable | Strict opt-in example exposes exact verified paid-page reference; base still unavailable |
| Grace status/deadline | Labelled synthetic sidecar | Exact opt-in definitions support not_approved/active/expired_review; not_applicable/resolved supported without timers |
| Notifications | Labelled legacy sidecar, delivery OFF | Exact opt-in event identity, dedupe, account/revision, key-kind, expiry and delivery-OFF validation |

**No required closure fixture remains missing.** The original illustrative 100-booking pagination example remains untouched; no invented continuation is attached to it. The coherent closure family is separate.

## Optional capability compatibility

Capability **worker-product-fields-v1** is the exact Admin opt-in product extension, not another financial contract. Its five supplied examples are `not_approved`, `grace_active`, `grace_expired_review`, `verified_reference`, `notification_preview`.

The adopted Admin validator rejects unnegotiated additions, unknown top-level/nested fields, wrong capability response lists, unapproved/time-inconsistent grace, nonpaid/manual/off-page/future references, mismatched notice account/revision, duplicate dedupe IDs, wrong localization-key/kind pairs and delivery authorization. All eight exact notification localization keys map to English/Hindi/Telugu. Missing numeric parameters show unavailable rather than invented amounts or deadlines.

The candidate invokes this parser only for `product:` synthetic examples, explicitly opting in. It does **not** issue the proposed `p_capabilities` parameter, retry a live reader, install a signature, persist notice delivery or start any scheduler. Old base responses remain strict and unchanged. Financial authorization flags remain OFF on all five product examples, while read-only visualization is explicitly labelled synthetic.

Page-local references are projected only after validation; exact payment ownership is retained. Grace is display-only and cannot accept a bank/passbook, withhold money or gate work. Notices are non-delivered display items keyed by Admin dedupe_id and filtered by account/revision/expiry; locale/reconnect do not manufacture a new event.

## Genuine release blockers, not fixture requests

1. Separate owner approval for hosted adoption/installation and independently for Plan A Cashfree or Plan B UPI activation. Both configurations remain production OFF.
2. Owner-controlled, externally sealed private restore and full canonical obligation/destination/Cashfree authorizer/preparation/lifecycle/concurrency/rollback/performance evidence. Selected-schema synthetic proof is not production financial certification.
3. Historical unique-obligation certification and original evidence for unresolved earnings. Existing protected settlements and current payment rights must remain unchanged; no repair is authorized here.
4. Genuine old/new clients and authenticated two-account staging isolation, including page negotiation/revision and fail-closed downgrade. Synthetic sample switching is not authenticated acceptance.
5. Approved private/versioned passbook submission, ownership/review/retention/deletion and legacy-document acceptance evidence. Camera/Gallery here remain local fake-document workflows; no real submission.
6. Server implementation and approval of optional capability negotiation/issuance, verified provider reference journals, explicit grace policy and durable transition/dedupe journals. No live reference/grace/notice authority is enabled by these examples.
7. Physical Android acceptance, native language voices, permissions/picker recovery, Back/resume/countdown and audio focus: **NOT RUN** without a device. The harness is local-only and cannot certify real booking alarms/OTP coexistence.
8. Plan A's Cashfree funding/NEFT/account readiness and separate approvals; Plan B's additional bank-approved limits, RazorpayX/account/approver/webhook/fixed-egress requirements. Cashfree does not depend on UPI activation.

## Freeze

The isolated implementation is frozen after final acceptance corrections. Further feature development is not started. Reopen only for a specific reproducible defect or failed acceptance step. Production remains unchanged and no migration, publication, real document upload, notification, payment or provider activation is authorized.
