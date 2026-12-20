# Joint contract closure — 20 December 2026

Admin base 70d1e5f4; latest Worker snapshot **8ab8d340**. The earlier cccf5462 incompatibility is historical and is not a current blocker. The supplied Worker Phase 3 report and runtime `smartPayoutAdmin.ts` import `smartPayoutPhase2.ts`, which is byte-identical to the Admin authoritative source. No adoption adapter or competing API has been created.

Frozen contract: **smart-payout-worker-v2**. Policy: **smart_booking_v2**. RPC: **get_my_smart_payout_contract(p_booking_cursor bigint, p_payment_cursor uuid, p_limit integer, p_revision text)**. Production RPC installation/activation is not authorized.

`contract/frozen-original/` retains the exact schema, fixtures.json and all 37 original individual fixtures. This is a byte freeze, not a regenerated equivalent. Two original feature-authorized specification inputs and the distinct approved retry example keep their original flags. All 19 Phase 3 active fixtures are included unchanged in the handoff as dated synthetic references, not production permission.

## Exact closure scenarios

- mixed-daily-weekly-saturday-payment: original ordinal 10 daily and ordinal 11 weekly, one 35,800-paise prepared UPI payment, exact membership, Saturday 26 December 20:00 IST. Active authorization is fictional specification permission only. Same-Saturday consolidation in production remains unapproved.
- bank-upgrade-weekly-original-daily-route-scheduled-spec-only: three original weekly obligations. Only unsent ordinal 11 changes to bank_daily with an authorized synthetic daily-bank processing time. Claimed ordinal 12 and unknown ordinal 13 stay UPI with original membership and no countdown. Synthetic destination versions are explicit in context.json because the frozen response contains no destination identifier. This is UI/contract evidence, not restored canonical destination parity.
- paginated-membership-off-booking-page-page-1: consistent 3-booking/2-payment global totals, 53,700 paid paise, two successful payouts. First payment covers booking 3.
- the requested bookings-page-2 and payments-page-2 files are alternative names for the **same complete second RPC response**: two lower-ordinal bookings and the lower-UUID payment covering both, same account/revision/global totals. The existing RPC always returns both arrays; it has no independent endpoint/omit-page flag. Send BOTH previous cursors with p_limit=2. Merge either continuation once, not both; duplicate replay is rejected. Both next cursors are null. No new pagination API is introduced.
- changed-revision, switched-account and elapsed-expiry examples are structurally valid inputs with rejection context. Expiry is tested at 120,000 monotonic milliseconds; timestamps are never refreshed to manufacture a pass.

The **original illustrative pagination sample** has no bookings, cursor 10, and totals 100/20. It cannot be truthfully paired with a complete 100-booking keyset history: it omits its first-page records. It remains byte-identical. Use the separately labelled coherent closure family for end-to-end UI pagination, not an invented continuation for that old sample.

## Adoption and verification

Use the frozen schema and semantic validator exactly. Read manifest.json/SHA256SUMS before copying; hash source bytes and fixture bytes, not parsed JSON. Test with the actual adopted Worker adapter in worker-reference/. That reference is test evidence only and must not replace the Worker's current adapter. Base Worker source requires no change for these eight fixtures.

Tests cover original input semantics, exact shared-source identity, active synthetic display acceptance, OFF fallback, monotonic expiry, account switching, revision rejection, complete membership and page replay. The latest Worker report's Android/browser counts are **reported upstream evidence**, not rerun here. Genuine two-account hosted access, physical devices and canonical full-restored financial performance remain not run.

Product additions are separate opt-in definitions in PRODUCT-FIELDS.md. Old clients keep receiving the frozen strict base response. Latest Worker rejects unnegotiated additions by design. Negotiated extension adoption is pending, not claimed compatible with unchanged Worker runtime.
