# Admin compatibility handoff — no execution authorization

No SQL, functions, settings, provider or booking changes are requested for installation by this package. Worker UI alone becomes dismissible on the new native build.

Confirmed live read-only: Worker Android force configuration latest/minimum 111; public get_app_update_decision signature preserved (_app,_platform,_build). Inspected SQL dispatch eligibility and booking acceptance contain no version cutoff. Keep server booking authority, approvals, authentication, offer expiry, scoring and financial rules unchanged.

Before rollout, independently verify hosted dispatcher/scheduled sender/heartbeat do not exclude otherwise eligible workers solely for outdated app_version/build_number. Worker audit did not certify hosted Edge parity. Do not lower auth/schema/security requirements for truly incompatible APKs.

Older clients contain the prior blocking UI and native preflight. This Worker change cannot retrofit those via database settings. Owner-approved update mode OFF/soft or a compatible min-build change may avoid their old lock; verify the oldest supported actual APK and official-store contract on both native popup and React surface first. Do not change production configuration as part of this preparation.

New debug 113 uses production connections and will not naturally force below live minimum111. Use a fully isolated backend/Firebase environment for the force/booking matrix; do not raise live minimum for test screenshots. Final publication and store/release signing require separate approval.
