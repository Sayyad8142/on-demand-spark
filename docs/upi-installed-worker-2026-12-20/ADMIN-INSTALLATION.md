# Temporary UPI collection and earnings hold — installed status

20 December 2026. Approved base candidate: `947f9a93`.

## Exact production installation

| Item | Status | Evidence |
| --- | --- | --- |
| Nine-function collection/hold candidate | Installed at 12:36:36 UTC | `20261220123636_d1a738c1-2f65-4954-b54a-1c9d55ce3dd5.sql`; installed SQL equals the approved candidate byte-for-byte after trimming file-edge whitespace. All nine original fingerprints matched before installation; the transaction rechecked them. |
| Four Admin-only read monitoring functions | Installed at 12:37:10 UTC | `20261220123710_6b62554d-bd2a-4260-87bd-006d5317e897.sql`; matches approved monitoring SQL. Real database-role Admin reads and non-Admin denials passed. |
| Existing pre-registration permission reader | Installed at 12:37:52 UTC | `20261220123752_9769089d-ef0e-48d4-8b1f-a8fc43e9df39.sql`; its original fingerprint `59a188d75886de9780a0f610eff84869` matched. Only public collection permission/optional bank/disabled execution/message are returned; no worker or financial data. |
| Read-only production assertions | Passed at 12:39:48 UTC | `20261220123948_365b7c68-4c5d-4720-8d11-caeecf09e2a0.sql`; transaction explicitly READ ONLY, temporary roles/claims only, no account or financial record changes. |
| Admin display | Present and checked in development; **not published** | The production entry asset `/assets/index-BfkuQDdA.js` contains neither the hold card identifier nor renewal message. Explicit Admin publication remains required. |
| Worker signup | **Not adopted** | Latest read-only Worker snapshot `a50d4a86` still sends `p_upi_id: null`. Its hold candidate is isolated, not ordinary signup. Exact adoption instructions accompany this report. |

Approved candidate SHA-256: `f1ae966ec47ec16db4a92813349009cdea3fc5c3733b72eb99d9edeabd52f894`. Approved monitoring SHA-256: `070df0446ac58b5668098dbef173f382287db2405c62277c8e95a28ee629be4e`. Each installed migration file has the identical hash.

## Preserved production behavior

Only the collection setting changed from false to true (plus its update timestamp). RazorpayX enabled=false, UPI live=false, owner hold=true; `upi_execution_allowed()` now returns unconditional false. Renewal or settings cannot release UPI funds. Monthly transactions remain 150; daily count 50; per-transfer ₹2,500; daily ₹31,000; monthly ₹1,89,000. These are unchanged configured limits, not proof of external bank-wide usage or approvals.

Cashfree enabled=true, automatic NEFT, ten instant entitlements, 20:00 IST daily settlement, cutoff unchanged and bank-for-dispatch enforcement=false. All 42 scheduler definitions/active flags and the five canonical function fingerprints below matched before/after. No sender, scheduler, bank eligibility, entitlement, settlement, financial contract or Smart Payout activation was changed.

| Unchanged function | MD5 of complete installed definition |
| --- | --- |
| `_cashfree_bank_eligible(uuid)` | `87e81e367d478dd7c0394d6aab3e09fa` |
| `_cashfree_reserve_instant(uuid)` | `d29c4f9ef43fd34f9830862e24552db2` |
| `claim_payout_for_initiation(uuid,text)` | `3362b0e6d9283b486ca97e0508c967ff` |
| `payout_bank_execution_allowed()` | `0ae0484a19c411ad2be6c0c0bc1c979b` |
| `register_worker_v2(text,text,text,text,text,text,text,text[],text,text)` | `11dfa664a1fe9cee159fed9deb775f0e` |

The canonical reassessment's bank branch is byte-identical to the approved baseline; only the no-bank UPI explanation changes. Existing safely unsent bank-upgrade preparation, duplicate allocation protection and attempted/processing/unknown-original exclusions remain in place. Collecting UPI alone does not register a provider beneficiary or release old failed holds.

Five active owner-settled holds remain ₹911. Legacy unresolved remains ₹7,681 (38 failed ₹7,561 + one awaiting ₹120). Monitoring excludes these, owner holds, historical/offline settlements, active allocations, attempts, references, uncertainty and settled earnings. No payable amount was inferred or repaired for the previously investigated missing earning. No repeat investigation occurred.

## Verification actually performed

- Production: all nine candidate fingerprint checks; existing reader fingerprint; before/after Cashfree/settings/scheduler comparison; read-only Admin and non-Admin database-role checks; anonymous denied save/monitoring; unlinked-account save denial; verified-phone registration rejection; owner/historical invariants.
- The role assertions use transaction-local claims and an existing Admin identity. They are database authorization checks, **not genuine Worker/Admin login or successful signup evidence**. READ ONLY prevents any financial or worker write even if a check were wrong.
- Running application: three checks against real hosted APIs passed — anonymous collection permission returned exact expected fields; anonymous Admin reads and UPI writes returned 42501; the served card displayed unavailable access instead of invented zero balances or send/release buttons. Screenshot inspected.
- Offline: 64 focused tests / six files passed, including the actual candidate hold/save/rollback/duplicate/identity paths, unchanged bank preparation, historical exclusions, limit rules and five added permission tests. Explicit UPI save response was asserted exactly. These are disconnected fixtures, not actual hosted completion or bank-transfer certification.
- Full offline Admin suite: **136 files / 1,346 tests passed**, exit code 0, in 107.91 seconds. Existing server-rendering warnings did not fail checks.
- Latest platform typecheck: build OK after code changes.

No existing Cashfree payout row was updated in the checked post-installation window, so this window provides no new provider-confirmed transfer evidence. Source/settings/scheduler parity is verified; future natural Cashfree outcomes remain observation, not a payment test.

No genuine phone-verified UPI-only registration, booking completion or bank upgrade was created in production. No real or test payment, beneficiary registration, release, document action, Edge deployment, full Smart Payout activation or publication was initiated. Existing previously authorized Cashfree operations remain running independently.

## Security findings and deliberate public access

The database linter reported 189 pre-existing findings after the approved candidate/monitoring installs. The public pre-registration reader adds one intentional anonymous SECURITY DEFINER advisory: before signup it must read the protected collection flag, and it returns only four non-personal values, has no arguments/dynamic SQL/write path, a fixed search path, and grants no table access. Anonymous table access is denied in regression tests. Supabase's published advisor guidance permits intentional findings to be evaluated against the intended access model; the broader saved security scan did not flag this reader. It is not a claim that the project is security-clean.

The quick project scan still reports unrelated existing findings, including public access rules on flats/app_config; they were not changed in this narrowly approved installation. A separate security remediation review can address these without mixing changes into payouts.

## Remaining actions and decisions

1. Worker project adopts the supplied existing reader, exact registration parameters and explicit post-registration UPI save confirmation; test ordinary signup/OTP/availability/completion and account switching there. Its frozen financial contract and inactive Smart controls stay unchanged.
2. Owner approves publishing the existing Admin hold card, then checks its signed-in production display. The monitoring functions are already live; published frontend is not.
3. Observe the next genuine authorized UPI-only signup/completion and normal existing Cashfree operations. Do not create a payment merely for this verification or ask for secrets.
4. UPI execution, fund release and full Smart Payout 2.0 activation remain NO-GO pending separate explicit owner authorization and readiness. No restoration or new infrastructure is required.

## Rollback boundary

The earlier approved rollback SQL is retained, not executed. It restores the captured nine functions/turns collection OFF and removes monitoring, without deleting UPI identifiers or financial history. An operator must recheck current fingerprints before any rollback. The additional reader can be reverted independently to its original signed-in-only definition/ACL; remove its anon grant and restore the original response only under separately authorized rollback. Do not run the original rollback blindly after intervening deployments. A rollback of the old execution function alone would remove the temporary unconditional stop, so recheck both disabled settings/owner hold before any rollback; no rollback is authorized now.
