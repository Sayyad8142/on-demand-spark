# Coordinated retirement

- Packages here are preparation only; never copy into auto-deploy paths or run against production without separate owner/Admin approval. Why: this repository shares booking and payment infrastructure.
- Retain all movement history and legacy endpoints; scoring edits must exclude only identified step-origin incidents and preserve other scoring terms. Why: missing steps are not worker fault.
- The owner approved the final combined score policy and 45-minute/6-hour diagnostic reachability on 2026-12-15; production execution still needs separate approval. Use only `database/final/`: one combined policy migration and one all-worker correction, never the superseded duplicate corrections. Why: device scheduling must not silently change production scoring, repeat corrections or bypass the penalty shield.
- Admin completion policy lives in `admin-otp-policy/`: normal Admin End-OTP completion requires verified Start, anything else is the audited emergency override; never backfill Start evidence and keep `baseline/` byte-identical to production. Why: the migration and its tests are guarded by those fingerprints.
- The Cashfree change is the test file under `admin/cashfree-test/` only. Why: payment source is out of scope.
