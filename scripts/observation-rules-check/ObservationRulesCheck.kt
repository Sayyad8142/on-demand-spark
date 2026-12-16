import app.didisnow.worker.ObservationRules as O
import app.didisnow.worker.HeartbeatRules as H
import app.didisnow.worker.BackgroundAuthRules as B
fun main() {
    check(B.legacyOwnerMatches("same-account", "same-account"))
    check(!B.legacyOwnerMatches("previous-account", "current-account"))
    check(!B.legacyOwnerMatches(null, "current-account"))
    check(!B.legacyOwnerMatches("same-account", null))
    check(!O.DIAGNOSTIC_BATCH_UPLOAD_ENABLED)
    check(O.watchdogDeadline(99, null) == 99L)
    check(O.watchdogDeadline(99, 199) == 99L)
    check(O.watchdogDeadline(0, 199) == 199L)
    check(O.iso(0) == "1970-01-01T00:00:00.000Z")
    check(O.generation("2") == 2)
    check(O.generation("uuid") == null && O.generation("0") == null)
    check(O.identity("r", "b", 1, 99, "popup") != O.identity("r", "b", 2, 99, "popup"))
    check(O.identity("r", "b", 1, 99, "popup") != O.identity("r", "b", 1, 199, "popup"))
    check(O.keep(1000, 500, 0))
    check(!O.keep(1000, 1100, 0))
    check(!O.keep(O.MAX_AGE_MS + 1000, 500, 0))
    check(!O.keep(1000, 500, 6))
    check(H.appStateFor("open", false) == "background")
    check(H.appStateFor("foreground", true) == "foreground")
    check(H.appStateFor("fcm_received", true) == "background")
    println("20 native observation/activity rule checks passed")
}
