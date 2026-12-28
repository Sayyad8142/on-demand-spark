# Worker contract for the final Cashfree NEFT revision

Status: Worker consumer implemented and tested. The core policy/worker schemas are byte-identical to Admin `c9958e80` (SHA-256 `56e35be642e6a0fce04864a2aec6d18df1806851dfbe4ee95ef81e02ad11dd9c`). The own-worker envelope remains an additive installation dependency on the existing Admin-owned readers. This is not a new endpoint or financial engine. No Worker migration is included.

## Existing own-session readers

`get_my_payout_v2_status` returns the existing backward-compatible fields plus `payout_policy`. Its shape is defined by `src/lib/cashfreeNeftPolicy.ts`; the same additive object can be returned by the other existing payout readers so Worker and Admin totals share one backend authority. Inputs remain parameterless and session-derived.

Exact envelope: `{contract_version:1, generated_at, policy, worker}` in `payout_policy`.

- `policy`: Admin's exact `identifier`, `version`, `activated_at`, `issuance_enabled`, `provider:cashfree`, `transfer_method:neft`, `immediate_booking_limit:5`, `daily_time_ist:20:00:00`, `bank_optional:true`, and false RazorpayX/UPI/PD/RPD/fallback flags.
- `worker`: exact Admin `worker_id`, `worker_name`, `registration_completed_at`, `cohort:new|grandfathered`, `policy_version`, `lifetime_completed_count`, nullable `first_five_completed` and `remaining_first_five`, nullable `current_classification`, `next_booking_classification`, `bank_status:not_added|submitted_unverified|invalid|restricted`, `masked_account_number`, `execution_ready`, `restriction_reason`, `balances`, `next_cycle_at`, `last_confirmed_payout_at`, `provider_reference`, `utr`.
- `balances`: disjoint `on_hold`, `pending_immediate`, `pending_daily`, `processing`, `failed_unpaid`, `restricted`, `paid`, `total_unpaid`. Total unpaid excludes paid and includes restricted. Historical protected/uncertain amounts must not become issuable merely because a placeholder is unpaid.
- Inactive policy may have `activated_at:null`; no first-five promise is shown without issuance activation. Grandfathered workers have null first-five fields and `next_booking_classification:grandfathered`.

The copied Admin schema is used directly for validation; a display-only projection supplies existing Worker card property names. No Worker engine, independent counter or competing policy schema is used. The Worker refuses contradictory, synthetic-marked or incompatible replies. An invalid present final payload cannot fall back to daily slots. A missing final envelope preserves readable legacy history and balances without advertising first-five benefits.

Admin's new overview operation is not installed and its release status explicitly says the financial component is incomplete/unactivated. The Worker integration does not claim that the own-session reader or safety cutover has been installed.

## Secure bank submission

`get_my_bank_details` retains its existing masked fields and `can_edit`, and adds:

```json
{
  "bank_submission_contract": "worker-bank-submission-v1",
  "beneficiary_creation_on_save": false,
  "ownership_verification_on_save": false,
  "bank_submission_status": "submitted_unverified"
}
```

These values assert implemented server behavior, not configurable promises. The Worker requires this capability plus `can_edit:true` before submitting; a legacy endpoint cannot accidentally trigger beneficiary provisioning. `submit_my_bank_details` retains existing exact arguments:

`p_account_holder_name`, `p_account_number`, `p_account_number_confirm`, `p_ifsc`, `p_bank_name`.

Successful replies retain `success:true`, `outcome:submitted|corrected|unchanged` and masked `bank`. Submission is unverified. No beneficiary, ownership verification, payout initiation or immediate bulk held release occurs in this endpoint. Bank-dependent held obligations become pending with their original IDs/ordinals and next eligible daily cycle; unrelated holds remain.

## Registration — one Admin-owned worker-bank-onboarding

Preserve the current authenticated prepared candidate, private bank candidate and recovery architecture. Worker requests:

- `current` with no supplied identity.
- `prepare {full_name}` after OTP; identity and phone from verified session.
- `save_manual {request_id,source:manual|passbook_scan,account_number,confirm_account_number,ifsc,holder_name,bank_name}`.
- `confirm_manual {candidate_id,confirm:true}` only after the worker reviews fields and presses Save.
- `complete {service_types,community,session_id:null,manual_candidate_id}` for manual/scanned completion.
- `complete {service_types,community,session_id:null}` for explicit Skip under `bank_required:false`; never insert a second worker over an existing draft.

An absent endpoint can still expose ordinary registration through the existing `register_worker_v2` only after verified identity, bank-optional policy and `get_my_login_eligibility:not_registered`. Null bank fields and `p_upi_id:null` are sent, pending Admin approval and payout readiness false must be confirmed. Existing accounts and drafts cannot use this insertion path.

Keep current masked candidate/error/replay response shapes, `bank_verified:false`, account matching, request replay and atomic idempotent completion. No UPI/RPD session is accepted by the final Worker screen. Private candidate submission/completion must also have no premature beneficiary provisioning.

## Admin-owned release dependencies

The Worker intentionally contains no database migration, financial issuance function, scheduler, webhook or retry orchestrator. Admin must install one coherent candidate after rebasing against actual hosted definitions and backup evidence. That candidate must implement protected encrypted bank storage, raw-column privilege cutover, server cohort timestamp, lifetime locks/ordinals, deferred held release, NEFT-only execution boundaries and protected historical obligations. Reuse the active daily job `imps-daily-send-2000ist` (`30 14 * * *`); no duplicate job. Sender readiness must be established separately from RPD connectivity.

This contract is a deployment interoperability dependency, not a request for policy approval.
