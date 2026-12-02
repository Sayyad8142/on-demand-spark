# Worker Payout V2 — implementation and integration status

## SOURCE — implemented in the original Worker App

- Signup Step 2: **Receive your earnings**, recommended expandable bank entry, expandable UPI entry/optional local QR decoding, camera/gallery passbook scanning, review and manual corrections, large inputs and safe-area-aware action. No Skip option for new signup. The other signup steps are not redesigned.
- New signup validation accepts a complete bank account, a syntactically valid UPI ID, or both. Neither is rejected; partly entered bank data must be completed or cleared. Matching confirmation and leading-zero OCR are preserved. Syntax-valid UPI is never called verified, and no UPI transaction is initiated.
- Bank and UPI values stay in memory through phone verification, not in the signup draft or OTP navigation/session data. Existing Admin registration is used after verification. Its UPI collection configuration is checked with that verified session so OFF/error cannot silently discard a submitted UPI ID.
- Profile entry and the existing bank page are now **Payment Details**. The page shows masked stored UPI, masked bank account, bank setup/registration/correction state and server payout readiness; verified/registered account restrictions and manager correction remain unchanged. Existing Edit Profile UPI management is retained under its existing Admin switch; no new unsafe writer was invented.
- Earnings uses the existing own-worker summary/earning/history RPCs, not a second set of locally computed booking estimates/totals. Server successful/remaining/reserved counts drive progress. Server payout mode decides daily mode. Next settlement is formatted in IST from the returned timestamp and time; no fallback to 7 PM or 8 PM and no guarantee of bank credit.
- Held totals remain separate from Paid and remain included in server pending earnings. Bank setup guidance links to Payment Details. Individual payout hold/failure reasons are shown only where the existing history response provides them; missing reasons are not guessed.
- Consolidated history retains the existing historical records, shows timestamps/type/reference/status and expands server-provided included booking earnings. A paid label requires server paid status and a valid paid timestamp; contradictory labels never create a Paid claim.
- Existing foreground confirmed-payout notices are retained and deduped in account-scoped memory across screen navigation. No new notification sender, provider transfer, database table, cron job or Edge Function was added.
- English, Hindi and Telugu copy added. No booking, dispatch, availability, OTP authorization, rating, ranking, Android version, provider configuration or production data changes.

## LIVE READ — connected Admin service on 2 December 2026

Read-only database definitions and settings were inspected; no production rows were modified.

| Interface | Current status |
| --- | --- |
| `register_worker_v2` | Existing authenticated verified-phone registration with bank parameters and `p_upi_id`. Stores UPI **only** when `collect_worker_upi` is true; does not enforce the new at-least-one rule server-side. Worker client adds that validation, but Admin must also enforce it atomically. |
| `get_worker_payout_onboarding_config()` | Authenticated-only; current `collect_worker_upi=false`. Signed-out signup cannot read this setting. UPI-only/both-method final registration cannot currently be certified or completed with UPI saved; the adapter refuses it rather than dropping the UPI value. |
| `get_my_bank_details()` / `submit_my_bank_details(...)` | Existing masked bank reader and protected bank writer reused with unchanged argument names and locking policy. The reader does not return masked UPI or a canonical selected payment method. |
| `get_my_payout_summary()` | Existing own-worker successful/remaining/reserved counters, mode, today/totals, next settlement, readiness and generated time reused. Current instant limit is **10**, settlement time **19:00:00 IST**, Cashfree IMPS execution **OFF**, bank-dependent dispatch setting **OFF**. The app will show this actual 7 PM setting until Admin changes it, not an invented 8 PM schedule. |
| `get_my_earnings(...)` | Existing own-worker cursor history; lacks per-earning hold reason and masked payment method. |
| `get_my_payout_history(...)` / `get_my_payout_detail(...)` | Existing own-worker cursor/detail endpoints with historical records and included earnings. Neither response provides the transaction-specific masked destination. History sometimes provides `failure_reason`, but does not return the payout's frozen/hold reason separately. |
| Existing UPI profile edit | Retained, not activated. No authenticated `upi_id` column privilege was exposed by the inspected column-grants query; no new secure own-UPI writer/reader or IFSC lookup was found in the inspected public/admin_private functions. |

## BLOCKERS — exact missing Admin capabilities/contract fields

The requested Admin V2 integration contract was not attached. A question requesting it is open. These capabilities require that supplied contract or separately approved Admin changes, not Worker-side payout logic:

1. **Own payment-method read/write contract:** secure UPI saving/editing, server validation, persisted-method readback, masked UPI, selected method and modification policy. Existing registration's UPI switch is OFF; enable/support collection and return a confirmed saved-method outcome without silently ignoring `p_upi_id`. Enforce at least one valid method atomically for new registration without forcing existing workers to repeat signup.
2. **8 PM execution/scheduling:** update the Admin-owned programme/scheduler to the intended 20:00 IST cycle and verify cutoff/backlog handling before activation. Cashfree IMPS is currently OFF. This app displays returned schedules and does not change settings or initiate execution.
3. **Held earnings:** extend the existing summary/earnings/history contract with authoritative hold reason codes/messages (UPI unsupported, incomplete registration, invalid bank, temporary provider issue) and actual held amounts. Do not infer those reasons from completion counts, a device clock or global provider state. Existing bank registration/correction guidance is already supported.
4. **Historical destinations:** `get_my_payout_history` and `get_my_payout_detail` need a transaction-specific masked destination/method from the payout snapshot. A current profile bank account must not be shown as the destination of old transfers.
5. **Confirmed notification events:** provider-confirmed instant/daily success and bank registration/correction events with stable server event/payout IDs and deduplication/receipt guarantees. Existing foreground success notices are supported; durable server/push deduplication across restarts and bank-status notifications cannot be certified from the current interfaces. No guessed push payload or sender was added.
6. **IFSC bank-name resolution:** supply the approved lookup interface if automatic resolution beyond reliable local OCR/manual bank entry is required. No lookup interface was found; bank names are not derived from an IFSC prefix.

## VERIFIED

- Focused initial checks: **95 tests passed** covering new payment validation, existing bank/OCR/registration/readiness/history safety.
- Final full regression suite: **1,175 tests passed across 114 files**, including malformed-timestamp and unknown-status safety cases.
- Preview build: latest checked entry **build OK**; the new test fixture type error was corrected. No speculative mobile-hook change or manual app build/typecheck.
- Actual `/auth` browser UI: bank-only, UPI-only and both-method review paths; neither rejected; partial bank plus valid UPI rejected; no OTP, bank submission or payout request sent. Payment values absent from localStorage. Public community loading was substituted with **one synthetic community fixture** because the live list did not complete during the initial check; this is not a live registration verification.
- Real local browser Tesseract OCR through signup gallery upload: a synthetic passbook extracted `001234567890` into both account inputs, preserving leading zeros; a manual account edit cleared confirmation. No image/bank/OTP/payout upload and no stored bank values observed. Native camera/gallery/ML Kit remains unverified.
- Actual signup at **320 / 360 / 375 / 393 / 412 px**, English/Hindi/Telugu: no horizontal overflow. UPI and narrow-language screenshots reviewed; readable wrapping and accessible actions observed. Keyboard/safe-area styling reused, but a physical Android keyboard was not exercised.
- Actual payout components rendered with **isolated synthetic server responses** at successful counts 0, 6, 9 and 10. Daily transition, held balance, included 400+610=1010 booking expansion, and Add bank details navigation to a fixture destination checked. This is not an authenticated worker readback or real payout.
- No browser page errors in successful signup/payout checks; no publication, provider transaction, migration or deployment.

## NOT VERIFIED

Live bank/UPI signup through phone verification, authenticated worker Payment Details/earnings/history readback, real provider holds/settlements and bank notifications remain unverified. `lovable auth-session --self` refused because this project's worker authentication is externally managed; no credentials requested and no production test account/booking/payout created. Physical Android camera/gallery/ML Kit, keyboard and installed notification behavior also require a worker session and real device.

No new Android release was built or published. Git branch synchronization/PR operations are unavailable under this workspace's repository restrictions; source changes are saved on the current branch without a merge or publication claim.
## Contract integration (2 Dec 2026, Admin export `WORKER_PAYOUT_V2_CONTRACT.md`)
- UPI saving: signup and Payment Details now use `save_my_payout_details({p_upi_id})`; registration sends `p_upi_id: null`. Unsaved UPI after signup is reported, not hidden.
- Payment Details reads `get_my_payout_v2_status`: mode (instant/daily/held), instant count, `next_expected_payout`, 8 PM IST cycle, server `hold_reason`, execution OFF notice.
- Bank saving stays on `submit_my_bank_details` (unified RPC discards bank errors).
- No new backend functions/tables. Not built: consolidated breakdown screen (`get_my_payout_v2_breakdown`), push notifications (none exist server-side).
- NOT VERIFIED: signed-in live readback; physical Android.

## Follow-up (2 Dec 2026)
- Payout history detail now uses `get_my_payout_v2_breakdown` (booking, completion date IST, contribution, total).
- UPI-only signup with failed UPI save → Payment Details recovery screen (typed UPI kept in memory, retry, Continue only after a saved method shows).
- Execution display: OFF → existing "not being sent yet" note; ON → instant/daily mode with processing time.
- Notifications: BLOCKED — contract §9 states no Payout V2 worker push event exists; nothing built.
