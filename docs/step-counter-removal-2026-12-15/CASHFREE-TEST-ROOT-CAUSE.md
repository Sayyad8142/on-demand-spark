# Existing Cashfree beneficiary test failure — isolated root cause

No Cashfree source, test, configuration, beneficiary record or payout was changed.

## Observed mismatch

The test expects provider calls `GET, POST, GET`; the current reviewed implementation performs `GET, GET, POST, GET` in its concurrent-duplicate scenario.

The additional GET is the intentional pre-creation lookup by full bank account and IFSC in `lookupExisting()`. It runs after the deterministic beneficiary-ID lookup returns 404 and before POST creation. Its purpose is to reuse an existing matching provider beneficiary rather than create a duplicate. The source marks this behavior `DUPLICATE_LOOKUP_BUILD = dup-lookup-20261214b`.

## Verdict

**Expected beneficiary lookup behavior + outdated test expectation.** The extra request is not evidence of a registration defect. The test still returns `outcome=reused`, does not mark review required, does not mark bank details verified, and performs no payout writes.

This source/test review does not prove production provider behavior or certify every registration path.

## Proposed test correction — separate approval required

Update the expected sequence to `GET, GET, POST, GET`, but also strengthen the mock so this is not merely changed to make the test pass:

1. Record request URLs as well as methods.
2. Assert GET 1 is the deterministic beneficiary-ID lookup.
3. Assert GET 2 contains the full account-number/IFSC lookup parameters.
4. Assert GET 4 repeats the deterministic ID lookup after the simulated concurrent 409.
5. Return an explicit not-found shape for GET 2 rather than a partially populated beneficiary object with no ID.
6. Keep the existing assertions that no review state, bank-verification state or payout table write occurs.
7. Add a separate case where GET 2 finds a matching verified beneficiary and assert reuse without POST.

Apply and run this only in the Admin project's own payment-test approval scope. It is deliberately excluded from the movement-removal Admin patch.
