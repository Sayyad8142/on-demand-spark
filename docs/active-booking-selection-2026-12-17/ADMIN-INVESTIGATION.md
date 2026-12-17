# Unexpected multiple ongoing bookings — Admin investigation

The candidate keeps a deterministic ongoing card and displays all own-worker ongoing booking IDs plus the existing Contact & Support action. Diagnostic uploads stay OFF; no automatic alert delivery to Admin is claimed. The worker shares the displayed IDs with support using the existing support process.

An authorized Admin should verify the worker assignment, server status, started_at and timestamps for each reported ID in the existing Admin booking view. Determine whether duplicate ongoing state is genuine or stale before taking any authorized booking action. The Worker app must not cancel, complete, start, reassign or reset OTP attempts to resolve this anomaly. No new Admin permissions or business action is introduced.

Physical testing must verify both IDs remain available, the selected booking's existing OTP navigation still uses its exact ID, and support opens. Any real correction requires the existing Admin authorization and audit process. No customer details, OTP values or credentials belong in the release evidence.
