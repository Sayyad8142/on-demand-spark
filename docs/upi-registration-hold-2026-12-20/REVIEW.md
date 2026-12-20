## Review: Isolated UPI registration review and temporary payout hold presentation
Status: findings
Reviewed at: 98cf0313e5f784160f35393818eb841f8ab8ebb3 (8 files changed)

### Checks
- lint: passed — No errors reported.
- knip: issues found — Kept 0 findings; named exports are pre-existing or used internally.
- freerange: unfinished — Still running at final read.
- typecheck: passed — Latest build log says build OK at 12:23:45; this postdates the snapshot, which retains the earlier confirmed test errors.

### Findings
#### 1. [medium] New role queries use unsupported options
- Class: Producer vs consumer shape
- Where: src/lib/__tests__/upiRegistrationHold.test.tsx:54-95
- Counterpart: tsconfig.app.json:41-43
- Trigger: Typecheck the frozen snapshot with the new test included under src.
- Impact: Nine getByRole calls pass `exact: true`, which ByRoleOptions does not support, producing TS2769 errors. The earlier build log confirms these errors; the latest successful build reflects newer edits outside this snapshot.
- Fix: Remove `exact: true` from all nine role queries in upiRegistrationHold.test.tsx; string accessible-name matching already preserves the intended exact matches.

### Open questions
- None.

### Not reviewed
- None.

Resolution: unsupported test options were already removed after the review snapshot. Latest automatic typecheck and final 392 focused tests passed.
