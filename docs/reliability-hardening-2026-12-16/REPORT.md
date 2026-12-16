# Didi Now Partner — final client reliability hardening

16 December 2026. Preserve accepted performance phases `61e525b9` and `a227f221` and final verification `484577d8`. This report supersedes earlier release-readiness evidence for the current candidate. This turn implements confirmed client read/recovery/isolation fixes only. No production database, Edge, booking-selection, dispatch, availability, OTP authorization/cadence, payment, payout, scoring or Mandatory Update rule is changed. Diagnostic upload gates remain **OFF**.

## Before → after behavior
| Confirmed issue | Before | Corrected behavior |
|---|---|---|
| Initial heartbeat waited for profile | App passed no identifier while uncached profile was loading; a hang could defer connectivity indefinitely | Hook starts from the account and resolves its own worker via bounded shared identity, independently of profile completion; never substitutes login ID as worker ID |
| Shared identity waited indefinitely | A registered stalled source or direct query could hold identity consumers forever | Source wait limited to 1.5 s, total identity operation limited to 6 s; concurrent callers share one read; transport abort supported; missing/error never guessed as identity |
| Profile/snapshot/read stall | Profile had no deadline; non-abort-aware transport could keep snapshot waiting | 6 s bounded races and AbortSignal; late answers rejected, retry controls/stale verified display retained |
| Timeout while still online | Missing worker ID recovered only on `online`, leaving a visibility-only return without recovery | One shared account/client listener handles foreground/native resume, online and refreshed-auth signals; two finite retries at 2/5 s after failures, then stops until a lifecycle signal or manual retry |
| Multiple recovery listeners | Home and shell could each wake overlapping reads | Reference-counted lifecycle listener set; invalidate without cancelling an already-running same query; normal active-job realtime channel remains shared |
| Reminder identity failed once | Native reminder channel initialization was not revisited; completion reminder's worker ID could stay unresolved | Recovery retries missing channel identity once in-flight; no second channel; existing completion check can resolve missing identity and is bounded/single-flight; native reconciliation and original OTP precedence/cadence remain |
| Late account-A read after logout/switch | Settled source/profile could re-prime memory or persist an account-keyed cache after clearing | Startup generation invalidated at beginning of logout/account change; guards around identity/profile/snapshot/handoff/realtime side effects; query cancellation; old A responses rejected even after logging back into A |
| Heartbeat response after switch | Implicit current-session send/response could outlive initiating account | Explicit initiating JWT, expected-account checks, bounded send, generation checks before token-clear/diagnostic effects; no wrong-account send; post-boot caller audited and passes its account |

Retries are finite recovery bursts, **not a new polling/background service**. The existing 30-minute heartbeat and existing OTP/offer timers remain. Simultaneous native/web wakes are coalesced; no client cache authorizes booking/OTP/availability actions. A successful profile/state refresh does not turn a worker ON.

## Focused verification
- Existing startup/booking/OTP/heartbeat tests passed after the corrections; a source-settlement race found by a regression was fixed without reintroducing duplicate reads.
- New tests cover stalled sources, aborted identity, subsequent recovery, finite retry limits, foreground/online/auth-refresh recovery, pending A → B, logout → same A, delayed profile/cache writes, stale snapshot refusal, heartbeat attribution, deferred authentication token-repair isolation, and missing reminder-channel recovery.
- Browser on the running app with **mocked isolated responses**, not a real worker: true offline startup shows retry in 1.04 s, interrupted startup in 1.05 s, and stalled startup in 7.07 s. All three recover automatically without pressing Try again. Failed resume refresh retains the existing job, then updates after connectivity recovery. Zero page errors in those checks.
- Physical Android, real FCM, actual customer/work/payment flows and signed packages **were not tested** here.

## Final verification results
| Check | Result |
|---|---|
| Complete regression suite including all new hardening tests | **188 files / 1,788 tests passed**, 148.77 s |
| Type checks after final source | **build OK**, no reported type errors |
| Final production build | **Passed**, 4.73 s; existing large-chunk warning remains |
| Capacitor synchronization and Android freshness guard | **Passed**, all 106 production files match |
| Native observation/activity, session/auth and bank-scan rules | **62 checks passed** (24 + 28 + 10), compiled with Kotlin/JDK 21 |
| Running browser, mocked offline/interrupted/stalled responses | **Passed**, automatic recovery and retained active-job refresh |
| Account isolation, same-account relogin and deferred token repair | **Passed in automated tests** |
| Current Google Play maximum | **Pending** |
| Full Gradle/Robolectric, signed APK/AAB, physical Android/FCM matrix | **Pending / not run**, not passed |

No unexpected failing regression remains. The intermediate source-settlement test failure was corrected and the complete final suite passed. The review’s post-boot identity finding was fixed; follow-up review reported no further behavioral findings, with minified-body review limitations noted below.

## Fresh release assets
106 production files match their Android copies byte for byte. Total web content is 3,622,384 bytes, not APK/AAB size. Final main App chunk is 729,882 bytes. Hindi/Telugu chunks remain included locally. The modest extra client guard/recovery code is intentional; no further splitting or request-reduction work is proposed.

## Multiple-active-booking selection — separate approval required
The documented risk is **confirmed in an offline SQL fixture**: newest-created active row is selected before display filtering. If it is a future `assigned` job, Home hides it and never considers the older ongoing job. Direct Start/Completion routes still use their explicit booking ID; native/reminder readers are independent, but the Home entry can be lost.

Recommended narrow correction: exclude not-yet-visible future assignments before choosing the newest row and add a deterministic tie-breaker, keeping the same worker ownership/status/action rules. Agree server/client IST and boundary behavior first. Details and approval question are in MULTIPLE-ACTIVE-BOOKINGS.md. **Nothing about selection was changed or deployed.**

## Review and static-check limitations
An independent source review identified a post-boot caller that omitted its account under the new heartbeat scope check. The caller was corrected and post-boot/wrong-session tests passed. No production or booking rule change was made. Targeted lint on the new reliability modules/tests passed; inherited explicit-any lint errors in the existing post-boot diagnostic reader are not changed, so repository-wide lint is not claimed clean.

The follow-up review found no additional behavioral findings and verified its snapshot’s local bundle references/exports and release instructions. Full reading of every minified module was incomplete; the final candidate is independently built, synchronized byte-for-byte and exercised in the browser, not claimed exhaustively reviewed at minified level. The earlier checksum manifest is explicitly marked historical; ASSET-CHECKSUMS.json here accompanies the current hardening build.

## Release candidate and handoff
- Candidate remains **10.0.10 (110), provisional** until the highest Play code across all tracks/drafts is confirmed.
- Android web assets are synchronized with the final verified build; per-file SHA-256 is recorded in ASSET-CHECKSUMS.json.
- Signed APK/AAB: **not produced**. Full Gradle/Robolectric, existing-upload-key signatures, real low-end startup/resume/FCM and old-installed-app compatibility await the owner's signing Mac and dedicated phones.
- Use the existing guarded commands in `docs/final-performance-release-2026-12-16/MAC-RELEASE.md`, with current final source and a fresh full test/build/sync/sign run. Do not publish or activate Mandatory Update.
- Server rollback is unchanged; no migration occurred. For app rollback use retained previous source in an approved higher-code release; do not attempt a Play downgrade.
- Updated DEVICE-CHECKLIST.md adds delayed-account and stalled-profile/identity scenarios to the previously prepared full physical matrix.

**Release recommendation: NOT READY for Play publication.** Client corrections are ready for physical verification after final automated results, but signing/store/phone evidence and the separate selection-policy decision remain open. Stop further performance development; the next stage is isolated physical testing/signing, with no unapproved selection or production change.
