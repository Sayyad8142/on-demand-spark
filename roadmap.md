# BulkPe registration restoration

- [x] Confirm successful Admin pilot, Worker hard-OFF gate, missing worker-bank-verification endpoint and absent worker_rpd/bank_privacy dependencies.
- [x] Restore first recommended BulkPe choice with accurate unavailable state and manual/passbook fallback; translate all new messages.
- [x] Full suite passed: 3,535 tests across 308 files; build OK. Mobile/desktop/language browser checks passed on preview and published c6342a0b, including retained fields and one isolated registration submission. Public registration page and live marker verified without simulated authentication.
- [ ] Activation blocked: Admin must install a fresh-OTP applicant-compatible verification contract and secure bank/reconciliation dependencies, verify BulkPe permissions/funding, then coordinate release gates. Exact evidence/actions: docs/bulkpe-registration-blockers.md. No payments or production changes authorized by testing.
- [x] BulkPe Instant Bank Verification activated for registration against the deployed `worker-bank-verification` contract; published and verified live at revision `1a4d073d` (stand-in responses only).
- [ ] First genuine ₹1 verification and registration — waits on owner authorization of a chargeable test.
