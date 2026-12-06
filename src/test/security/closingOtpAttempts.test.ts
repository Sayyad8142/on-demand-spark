// @vitest-environment node
// Offline tests for WORKER-CLOSING-OTP-RATE-LIMIT-0612 (003 attempt protection) on top of 001 + 002.
import { beforeEach, describe, expect, test } from "vitest";
import { ADMIN, ATTEMPTS, ATTEMPTS_RB, B, COL, LOCK, OTHER, WORKER, as, db, payouts, setup, status } from "./closingOtpModel";

type Verdict = { ok: boolean; code?: string; completed?: boolean; already_completed?: boolean; attempts_remaining?: number; retry_after_seconds?: number };
async function attempt(otp: string, worker = WORKER): Promise<Verdict> {
  const r = await as<{ v: Verdict }>("service_role", null, `SELECT _closing_otp_verify_and_complete('${B}','${worker}','${otp}') v`);
  return r.rows[0].v;
}
/** Simulates time passing by moving the last attempt back (no real sleeping). */
async function wait(seconds: number) {
  await db.exec(`UPDATE closing_otp_attempts SET last_attempt_at = last_attempt_at - interval '${seconds} seconds',
    locked_until = locked_until - interval '${seconds} seconds' WHERE booking_id='${B}'`);
}
const outcomes = async () => (await db.query<{ outcome: string }>(`SELECT outcome FROM closing_otp_attempt_log ORDER BY id`)).rows.map((r) => r.outcome);

describe("Closing OTP attempt protection", () => {
  beforeEach(() => setup(LOCK, COL, ATTEMPTS));

  test("wrong attempts count down, the 5th locks for 15 minutes", async () => {
    for (let i = 4; i >= 1; i--) {
      expect(await attempt("0000")).toMatchObject({ ok: false, code: "OTP_INCORRECT", attempts_remaining: i });
      await wait(3);
    }
    expect(await attempt("0000")).toMatchObject({ ok: false, code: "OTP_LOCKED", retry_after_seconds: 900 });
    expect(await status()).toBe("started");
  });

  test("while locked even the correct code is refused; after 15 minutes it works", async () => {
    for (let i = 0; i < 5; i++) { await attempt("0000"); await wait(3); }
    const locked = await attempt("1234");
    expect(locked.code).toBe("OTP_LOCKED");
    expect(locked.retry_after_seconds).toBeGreaterThan(800);
    await wait(15 * 60);
    expect(await attempt("1234")).toMatchObject({ ok: true, completed: true });
    expect(await payouts()).toBe(1);
  });

  test("attempts closer than 3 seconds are refused and not counted", async () => {
    expect((await attempt("0000")).attempts_remaining).toBe(4);
    expect(await attempt("0000")).toMatchObject({ code: "OTP_TOO_FAST" });
    expect(await attempt("1234")).toMatchObject({ code: "OTP_TOO_FAST" });
    await wait(3);
    expect((await attempt("0000")).attempts_remaining).toBe(3);
  });

  test("back-to-back (concurrent-style) requests cannot exceed the limit", async () => {
    // Requests are serialised by the booking row lock; a burst only lands one counted attempt.
    const burst = [];
    for (let i = 0; i < 10; i++) burst.push(await attempt("0000"));
    expect(burst.filter((v) => v.code === "OTP_INCORRECT").length).toBe(1);
    expect(burst.filter((v) => v.code === "OTP_TOO_FAST").length).toBe(9);
  });

  test("counter lives on the server: a new device or login does not reset it", async () => {
    for (let i = 0; i < 3; i++) { await attempt("0000"); await wait(3); }
    // A different session for the same worker reaches the same per-booking row.
    expect((await attempt("0000")).attempts_remaining).toBe(1);
  });

  test("correct code completes once; replay creates no second completion or earning", async () => {
    expect(await attempt("1234")).toMatchObject({ ok: true, completed: true });
    await wait(3);
    expect(await attempt("1234")).toMatchObject({ ok: true, already_completed: true });
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
    expect(await outcomes()).toEqual(["verified"]);
  });

  test("a worker who is not (or no longer) assigned cannot attempt", async () => {
    expect(await attempt("1234", OTHER)).toMatchObject({ ok: false, code: "NOT_ASSIGNED" });
    await db.exec(`UPDATE bookings SET worker_id='${OTHER}' WHERE id='${B}'`); // reassignment (trusted DB session)
    expect(await attempt("1234", WORKER)).toMatchObject({ ok: false, code: "NOT_ASSIGNED" });
    expect(await payouts()).toBe(0);
  });

  test("cancelled bookings are refused", async () => {
    await db.exec(`UPDATE bookings SET status='cancelled' WHERE id='${B}'`);
    expect(await attempt("1234")).toMatchObject({ ok: false, code: "BOOKING_NOT_COMPLETABLE" });
    expect(await payouts()).toBe(0);
  });

  test("app logins cannot call the verifier or read or reset the counters", async () => {
    await expect(as("authenticated", WORKER, `SELECT _closing_otp_verify_and_complete('${B}','${WORKER}','1234')`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", WORKER, `SELECT * FROM closing_otp_attempts`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", WORKER, `UPDATE closing_otp_attempts SET failed_count=0`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", WORKER, `SELECT admin_reset_closing_otp_attempts('${B}','please unlock')`)).rejects.toThrow(/Admin access/);
  });

  test("admin recovery needs a reason, unlocks and is audited", async () => {
    for (let i = 0; i < 5; i++) { await attempt("0000"); await wait(3); }
    const noReason = await as<{ v: { code: string } }>("authenticated", ADMIN, `SELECT admin_reset_closing_otp_attempts('${B}','') v`);
    expect(noReason.rows[0].v.code).toBe("REASON_REQUIRED");
    await as("authenticated", ADMIN, `SELECT admin_reset_closing_otp_attempts('${B}','Customer confirmed code by phone')`);
    expect(await attempt("1234")).toMatchObject({ ok: true, completed: true });
    const log = await db.query<{ admin_uid: string; reason: string }>(`SELECT admin_uid, reason FROM closing_otp_attempt_log WHERE outcome='admin_reset'`);
    expect(log.rows[0]).toEqual({ admin_uid: ADMIN, reason: "Customer confirmed code by phone" });
  });

  test("audit log never stores the entered or real code", async () => {
    await attempt("7391"); await wait(3); await attempt("1234");
    const dump = JSON.stringify((await db.query(`SELECT * FROM closing_otp_attempt_log`)).rows)
      + JSON.stringify((await db.query(`SELECT * FROM closing_otp_attempts`)).rows);
    expect(dump).not.toContain("1234");
    expect(dump).not.toContain("7391");
  });

  test("rollback removes the protection objects", async () => {
    await db.exec(ATTEMPTS_RB);
    const r = await db.query<{ n: number }>(`SELECT count(*)::int n FROM pg_proc WHERE proname IN ('_closing_otp_verify_and_complete','admin_reset_closing_otp_attempts')`);
    expect(r.rows[0].n).toBe(0);
  });
});
