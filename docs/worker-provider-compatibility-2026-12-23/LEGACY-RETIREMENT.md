# Separate legacy security deployment package — NOT DEPLOYED

Deployable scope: only `extract-bank-details` and `create-worker-payout-account`, returning no-processing HTTP 410. No database migration, provider API, secret, document handling, signup change or sender. Source copied byte-for-byte from Worker `ab11f0ac`.

## Pre-approval evidence and stop conditions

1. Owner must separately approve these two endpoint deployments, not financial activation. Admin must acknowledge full retirement rather than extraction-only replacement.
2. Capture private hosted source/bundle revision, function configuration and fingerprints, deployment timestamps and sanitized invocation counts by version/path. OPTIONS 200 from the earlier audit proves reachability only, not bundle contents or no dependency. No new hosted processing request was made here.
3. Inventory oldest actually supported installed Android app and store tracks. Fresh configured minimum is 111, but older/missing-build heartbeats remain. Source `72babf44` has unused extraction helper definitions; no active callers found. Source scans are not proof about all shipped binaries. Test the actual oldest supported binary's signup, bank update and scanner in isolation; stop if it calls retired endpoints or silently loses bank submission.
4. Confirm local Camera/Gallery OCR, secure `submit_my_bank_details`, registration and installed explicit UPI save do not depend on the endpoints. Existing worker profiles, bank/UPI/history, Cashfree and optional-bank work remain unchanged.
5. Run `bun verify-offline.mjs` from the unpacked package. It executes both handlers with fake requests, throwing if they touch body, secrets, network or logs; tests all common methods and checks response/headers. No real HTTP call occurs.

## Separately approved deployment procedure

After checks and approval, an authorized operator deploys **only** the two named functions from this minimal package using the project's normal function deployment controls. Do not blanket-deploy the Worker functions directory, modify secrets or change live payment/provider flags. Package configuration leaves both handlers reachable without a platform JWT gate: public reachability is safe because they always refuse processing and return no private data.

Record package SHA-256, exact deployed revision and both function configuration hashes. Deploy each independently and verify before proceeding to the next. No deployment command or automatic deployment script is included; approval remains a deliberate separate action.

## Hosted verification after approved deployment only

For each exact endpoint, test unauthenticated and authorized test-session requests with **empty/synthetic bodies only**, never real bank images, paths, worker IDs or provider data. Verify OPTIONS 200/CORS; POST, GET, PUT, PATCH, DELETE and malformed/empty payloads return 410 JSON `{ "success": false, "error": "legacy_workflow_retired" }`, JSON content type and `Cache-Control: no-store`. Verify no request body is parsed, no database/provider/document operation occurs and no sensitive values appear in logs. Inspect deployment parity rather than relying on preflight status alone.

Re-run isolated current/oldest-client local scanner, secure bank submission, signup and UPI hold/save tests. Production verification must not execute those mutating business scenarios. Observe sanitized invocation failures and user reports for the agreed monitoring window; interval/thresholds must be approved before deployment.

## Rollback and incident handling

If legitimate old clients break: stop further deployment, keep all financial configuration unchanged and use compatible client remediation. Do **not** automatically restore the archived insecure extraction/provider-creation implementations. A reviewed no-processing 503 fallback (same CORS/no-store, generic service-unavailable response) can provide temporary controlled refusal after separate approval; it still must not read bodies, use credentials or create beneficiaries. Such a rollback does not restore legacy functionality, and the outage must be acknowledged.

Restoration of processing requires a separately reviewed authenticated, session-owned, extraction-only or canonical-submission contract and explicit approval, not this package. Never roll back ledger/outcomes/destinations, replay requests, change balances or reroute an uncertain payout. Hosted bundle backup stays private and is evidence only, not an approved rollback artifact.