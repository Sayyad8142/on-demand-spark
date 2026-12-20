# Candidate boundary
- Smart Payout 2.0 is reachable only in the dedicated `smart-payout-candidate` build mode, using labelled invented read-only fixtures; normal builds retain the existing app and payment runtime. Why: owner approval and Admin's financial contract must precede adoption.
- The pure Admin adapter adopts the exact Admin smart-payout-worker-v2 schema and shared semantic validator, with memory-only session binding; missing/inactive/incompatible responses never mount the candidate in the normal app. Why: Admin owns the shared contract and production transport.
- The display adapter validates explicit server booking progress, immutable booking plans, reconciled payment membership, bank/passbook eligibility and server time; it never derives financial routing or writes money. Why: UI progress is not payment success or financial authority.

- Smart Payout candidate-only modules use the Admin shared v2 contract with a pinned aliased validator; grace/notices and release intent are preview sidecars, and the synthetic native focus plugin is copied only into the separate APK staging tree. Why: preserve the strict financial response and production dependency/native behavior.
