# Smart Payout Phase 4 — frozen contract closure

Contract smart-payout-worker-v2, policy smart_booking_v2, canonical get_my_smart_payout_contract. Worker inspected 8ab8d340, Admin base 70d1e5f4. No production changes or another adapter/API/engine.

Read REPORT.md, WORKER-COMPATIBILITY.md, PRODUCT-FIELDS.md, MISSING-EARNING.md, PASSBOOK-AUDIT.md, RESTORE-OWNER-STEPS.md and READINESS.md. Manifest identifies exact immutable originals, adopted source and newly labelled synthetic inputs. SHA256SUMS covers payload files; manifest excludes itself and the checksum file to avoid circular hashes. Package .1 is a delivery version, NOT a financial contract version.

Run from extracted root after installing pinned test dependencies: `bun run test -- src/lib/smartPayoutPhase4.test.ts`. Run generator only in a writable local review copy: `bun docs/smart-payout-phase4-20261220/contract/generate.ts`. Never regenerate frozen-original/ from current code. Worker-reference/ is exact adopted source for offline tests only, not an adoption overlay. No command invokes a provider or live candidate RPC.

Verify manifest hashes before adoption. Original 37 fixtures remain unchanged; original pagination is an incomplete illustrative sample, so use the explicitly coherent closure family rather than inventing lost first-page records. The two named continuation samples are alternatives of the same RPC result; do not merge both as new pages.

Existing Phase 2/3 candidates remain unchanged in the archive for dependency closure and historical proof; their dated compatibility statements do not override this Phase 4 report. Production installation, document deletion, payout activation and releases remain unauthorized.
