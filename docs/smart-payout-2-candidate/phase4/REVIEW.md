## Review: Synthetic payout fixture adoption, preview sidecars, release configurations, and isolated native harness
Status: findings
Reviewed at: ce881a182f974935d37c314dab7a9ebee4ab8885 (104 files changed)

### Checks
- lint: passed — No diagnostics.
- knip: issues found — Zero entries retained as findings; reference artifacts, shared-contract exports, and existing unused code do not establish shipping defects.
- freerange: passed — No findings in changed files.
- typecheck: passed — Latest available build log reports build OK.

### Findings
#### 1. [medium] Bank-only Skip navigates into a blocked state
- Class: Offer vs enforce
- Where: src/lib/smartPayoutPreviewSupport.ts:9-10
- Counterpart: src/pages/SmartPayoutCandidate.tsx:67-69
- Trigger: Open `?release=cashfree&scenario=active:cashfree_daily&tab=signup` and select Skip for now.
- Impact: Skip selects the no-method fixture, but the new bank-only gate rejects every non-bank-ready state. The earnings view and registration form disappear behind the configuration warning, so the offered no-method registration path cannot be reviewed in Plan A.
- Fix: Allow no-method/onboarding presentation in the Cashfree configuration through `releaseSupports` or a separate presentation gate in `SmartPayoutCandidateScreen`. Keep UPI payout fixtures excluded and preserve all fixture authorization and bank-eligibility flags.

### Open questions

### Not reviewed

## Resolution
The bank-only Skip finding was fixed by allowing no-method/onboarding presentation without enabling bank eligibility or UPI. Unit and browser checks exercise Skip and the retained earnings/update action.
