# Phase 4 final compatibility and exact outstanding requests

Authoritative response: `smart-payout-worker-v2`. Policy: `smart_booking_v2`. Proposed reader: `get_my_smart_payout_contract()`, with Admin-defined cursor/revision parameters. Separate APK package: `app.didisnow.worker.smartpayoutcandidate`. Owner identified the handoff as Admin `70d1e5f4`; Worker baseline is `8ab8d340`. Archive hashes and all manifest verification are in PROVENANCE.json. No hosted reader has been called.

The Admin Phase 3 document compares **cccf5462**, not Worker **8ab8d340**. Its earlier-envelope critique is valid for that older snapshot only; Phase 3 already adopted v2. This update does not introduce a competing contract. The exact shared source is used with only its dependency import pointed to an alias of pinned Zod 4.1.12, leaving production Zod 3 intact. The proposed adapter is copied verbatim alongside it. The older module is a compatibility re-export, not another schema.

| Requirement | Phase 3 Worker | Latest Admin handoff / Phase 4 result |
|---|---|---|
| Account key, revision, timestamps, expiry | Already resolved | Retained; switched-account and elapsed-expiry contexts exercised |
| Independent collection/execution flags | Already resolved | Original 37 unchanged; 19 new fictional active states are separate inputs |
| Seven exclusive balances | Already resolved | Retained; historical uncertainty remains a distinct reconciliation balance |
| Booking 3 instant / next daily; booking 10 daily / next weekly | Already resolved | Retained and tested against originals; combined fixture includes original booking 10 daily |
| Original classification vs settlement route | Already resolved | New bank-upgrade fixture is original **instant**, updated bank; no timestamp. No old Saturday countdown is invented |
| Complete off-page payment membership | Already resolved | Exact membership retained, classification honestly unavailable until booking page is supplied |
| Mixed daily + weekly history | Requested fixture | Resolved: `mixed_daily_weekly.json` and `combined_saturday.json` |
| Same-Saturday consolidated payment | Requested fixture | Resolved synthetically: two members, ₹358, prepared status, Saturday 8 PM IST. No processing timestamp/countdown is present; production consolidation still unapproved |
| Original weekly → daily bank with approved future time | Requested fixture | **Still missing**: new `bank_upgrade.json` is ordinal 3/instant with null timing. Older SQL rehearsal has weekly→bank but also null timing |
| Booking continuation | Requested fixture | Envelope/revision scenario supplied; `page_one` and `page_same_revision` contain **zero bookings** yet report 11 total. UI can load the exact empty continuation; no rows are fabricated. Populated page pair still needed |
| Payment continuation | Requested fixture | **Still missing**: all three page fixtures have zero payments, zero payment total and no payment cursor |
| Grace period | Requested source/fixtures | Approved/unapproved fictional sidecars supplied; exact deadline displayed only for approved synthetic scenario. No live grace field/source/decision exists |
| Notification previews | Requested source/fixtures | Resolved synthetically: 14 exact sidecar events, unique IDs, account, sequence, timestamp, expiry and delivery OFF; no live delivery or persisted delivery journal |
| Verified UTR/reference | Requested definition | Still absent from strict schema and sidecar. Display “Verified payment reference unavailable.” |
| Cashfree independent of UPI | Release preparation | `cashfree_daily.json` authorizes feature/bank readiness with both UPI flags false. Separate Plan A configuration works without Plan B |

## Exact requests for Admin, not independent Worker extensions

1. Supply **`weekly-to-bank-approved-time.json`** as a labelled synthetic v2 fixture: original `upi_weekly`, actual `bank_daily`, existing bank/passbook acceptance, and a genuinely Admin-approved future `next_processing_at`. Preserve the original classification and exclusive global summary; do not modify the supplied fixtures to create it.
2. Supply **`booking-page-one-populated.json`** and **`booking-page-two-same-revision.json`**, with disjoint exact booking rows and matching global metadata. The supplied empty-page pair tests envelope handling only, not a complete 11-booking history.
3. Supply **`payment-page-one.json`** and **`payment-page-two-same-revision.json`**, with a real synthetic UUID cursor, disjoint payment IDs, complete memberships and consistent global balances. Include off-booking-page membership; never guess membership from route or amount.
4. Define a separately approved source for **verified UTR/payment reference**: provider-confirmed versus requested/internal identifiers, masking, final/uncertain/reversed statuses, session ownership and refresh/revision behavior. No new strict RPC field is added here.
5. Define the approved live **grace deadline/status** source, effective date, cohort, timezone, approval/revocation/expiry semantics and review action. The synthetic 30 days and 15/7/3/1 reminders are proposals only; never forfeit earnings or block work locally.
6. Define a separately approved **notice event source**: stable event identity, account, revision/attempt ordering, expiry, delivery permissions, server-side deduplication/acknowledgment and locale fallback. Current previews are static lists, not a production delivery/deduplication implementation.

No remaining gap is claimed for basic revision, expiry, independent flags, original classification, strict schema or exact membership. Financial/historical certification, private passbook destination/consent and genuine provider/session evidence remain release gates, not new missing UI fields.
