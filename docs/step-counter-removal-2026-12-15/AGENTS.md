# Coordinated retirement

- Packages here are preparation only; never copy into auto-deploy paths or run against production without separate owner/Admin approval. Why: this repository shares booking and payment infrastructure.
- Retain all movement history and legacy endpoints; scoring edits must exclude only identified step-origin incidents and preserve other scoring terms. Why: missing steps are not worker fault.
- Final combined score policy and diagnostic reachability were executed with the one-time all-worker correction in `8b227ec9`; never re-execute final or superseded score migrations during release preparation. Why: completed corrections must not be duplicated or bypass the penalty shield.
- Admin completion policy lives in `admin-otp-policy/`: normal Admin End-OTP completion requires verified Start, anything else is the audited emergency override; never backfill Start evidence and keep `baseline/` byte-identical to production. Why: the migration and its tests are guarded by those fingerprints.
- Admin OTP SQL stays on hold until the actual Panel is ready and owner/authorized-super-Admin emergency permission is approved; the original broad-Admin SQL is reference only. Why: UI visibility cannot authorize emergency completion and historical Admin records are not proof of an override.
- The Cashfree change is the test file under `admin/cashfree-test/` only. Why: payment source is out of scope.
