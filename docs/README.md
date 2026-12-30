# Worker App documentation (active set)

This folder holds only material that the active project still depends on:

- Contracts, staged database/Edge changes and fixtures that automated tests read (removing them breaks the test suite).
- Staged, not-yet-executed changes named in `AGENTS.md` that wait for owner/Admin approval (OTP completion lock, worker linkage, heartbeat watch-only backup, Admin completion policy, connectivity, profile guard, startup read).
- Current Android release notes (`android-final-release-2026-12-16.md`, `android-release-10.0.11-111.md`) and payout/OTP contracts.

Build and maintenance guides live at the project root: `README-ANDROID-SETUP.md`, `DEVELOPER_DOCUMENTATION.md`, `WORKER_NOTIFICATION_FLOW.md`, `README-AUTO-OTP.md`.

## Historical material (archived 30 December 2026)

Completed audits, regression outputs, screenshots, source backups and superseded reports (897 files) were moved out of the active project into the owner's verified archive `Didi-Now-Worker-Removed-Files-Archive-2026-12-30.zip` (SHA-256 manifest inside). Every file is also recoverable from Git history:

    git show 1c106e37:<original path>

## Rules

- Do not add test output, screenshots, backups or generated packages here; save reports to the owner's Files instead.
- A document belongs here only when code, a test or a pending approved change reads it.
