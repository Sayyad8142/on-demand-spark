// @vitest-environment node
// Offline security regression for WORKER-SECURITY-OTP-0612 (WM-LIVE-01, WM-LIVE-08).
// Runs the staged SQL in docs/security-fixes-2026-12-06/closing-otp against an in-memory
// Postgres (PGlite) modelling the live bookings rules. No network, no shared database.
import { beforeEach, describe, expect, test } from "vitest";
import { ADMIN, B, COL, COL_RB, CUSTOMER, EDGE_COMPLETE, FORGE, LOCK, LOCK_RB, OTHER, WORKER, as, db, payouts, setup, status } from "./closingOtpModel";

describe("live model without the fix (proves both gaps)", () => {
  beforeEach(() => setup());
  test("assigned worker can forge OTP completion and a payout", async () => {
    await as("authenticated", WORKER, FORGE);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
  });
  test("assigned worker can read the customer's Closing OTP", async () => {
    const r = await as<{ completion_otp: string }>("authenticated", WORKER, `SELECT completion_otp FROM bookings WHERE id='${B}'`);
    expect(r.rows[0].completion_otp).toBe("1234");
  });
});

describe("WM-LIVE-01 completion lock", () => {
  beforeEach(() => setup(LOCK));
  test("worker cannot complete directly; no earnings", async () => {
    await expect(as("authenticated", WORKER, FORGE)).rejects.toThrow(/End OTP/);
    expect(await status()).toBe("started");
    expect(await payouts()).toBe(0);
  });
  test("customer cannot complete directly; no earnings", async () => {
    await expect(as("authenticated", CUSTOMER, FORGE)).rejects.toThrow(/End OTP/);
    expect(await payouts()).toBe(0);
  });
  test("worker cannot fabricate verification evidence without completing", async () => {
    await expect(as("authenticated", WORKER, `UPDATE bookings SET otp_verified_at=now() WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
    await expect(as("authenticated", WORKER, `UPDATE bookings SET completion_source='otp', completed_by='worker' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
  });
  test("worker or customer cannot overwrite the Closing OTP", async () => {
    await expect(as("authenticated", WORKER, `UPDATE bookings SET completion_otp='0000' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
    await expect(as("authenticated", CUSTOMER, `UPDATE bookings SET completion_otp='0000' WHERE id='${B}'`)).rejects.toThrow(/server-managed/);
  });
  test("legacy update_booking_status cannot be called by app logins", async () => {
    await expect(as("authenticated", WORKER, `SELECT update_booking_status('${B}','completed')`)).rejects.toThrow(/permission denied/);
    expect(await payouts()).toBe(0);
  });
  test("ordinary worker edits still work", async () => {
    await as("authenticated", WORKER, `UPDATE bookings SET notes='arrived' WHERE id='${B}'`);
    expect((await db.query<{ notes: string }>(`SELECT notes FROM bookings`)).rows[0].notes).toBe("arrived");
  });
  test("server OTP verification completes once; repeats create no second earning", async () => {
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(1);
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(0);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
  });
  test("completed booking cannot be re-opened to earn twice", async () => {
    await as("service_role", null, EDGE_COMPLETE);
    await expect(as("authenticated", WORKER, `UPDATE bookings SET status='started' WHERE id='${B}'`)).rejects.toThrow(/re-opened/);
    expect(await payouts()).toBe(1);
  });
  test("admin OTP completion still works and is audit-logged", async () => {
    await as("authenticated", ADMIN, `SELECT admin_complete_booking_with_otp('${B}','1234')`);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
    const ev = await db.query<{ type: string; meta: { admin_uid: string } }>(`SELECT type, meta FROM booking_events`);
    expect(ev.rows[0].type).toBe("admin_completion");
    expect(ev.rows[0].meta.admin_uid).toBe(ADMIN);
  });
  test("admin RPC refuses workers", async () => {
    await expect(as("authenticated", WORKER, `SELECT admin_complete_booking_with_otp('${B}','1234')`)).rejects.toThrow(/Admin access/);
  });
  test("admin direct completion still works", async () => {
    await as("authenticated", ADMIN, `UPDATE bookings SET status='completed', completion_source='admin', completed_by='admin' WHERE id='${B}'`);
    expect(await status()).toBe("completed");
  });
  test("other worker and anon cannot complete", async () => {
    expect((await as("authenticated", OTHER, `${FORGE} RETURNING id`)).rows.length).toBe(0);
    await as("anon", null, FORGE).catch(() => undefined);
    expect(await status()).toBe("started");
    expect(await payouts()).toBe(0);
  });
  test("customer cannot INSERT a completed booking when Start OTP is disabled", async () => {
    const id = "aaaaaaaa-0000-0000-0000-000000000002";
    await expect(as("authenticated", CUSTOMER, `INSERT INTO bookings(id,user_id,worker_id,status,price_inr,completion_otp,start_otp_required)
      VALUES ('${id}','${CUSTOMER}','${WORKER}','completed',400,'1234',false)`)).rejects.toThrow(/server verification/);
    const rows = await db.query<{ n: number }>(`SELECT count(*)::int n FROM bookings WHERE id='${id}'`);
    expect(rows.rows[0].n).toBe(0);
    expect(await payouts()).toBe(0);
  });
  test("worker cannot change collected-payment evidence on a completed booking or restore a historical payout", async () => {
    await as("service_role", null, EDGE_COMPLETE);
    await db.exec(`DELETE FROM worker_payouts WHERE booking_id='${B}'`); // historical completed booking with no payout
    await expect(as("authenticated", WORKER, `UPDATE bookings SET worker_collected_payment=true WHERE id='${B}'`))
      .rejects.toThrow(/server-managed after completion/);
    expect(await payouts()).toBe(0);
    await as("service_role", null, `UPDATE bookings SET worker_collected_payment=true WHERE id='${B}'`);
    expect(await payouts()).toBe(1); // existing authoritative collection trigger only
  });
  test("legitimate worker collection before completion still works", async () => {
    await as("authenticated", WORKER, `UPDATE bookings SET worker_collected_payment=true WHERE id='${B}'`);
    expect(await payouts()).toBe(0);
    await as("service_role", null, EDGE_COMPLETE);
    expect(await status()).toBe("completed");
    expect(await payouts()).toBe(1);
  });
  test("rollback restores the previous behaviour", async () => {
    await db.exec(LOCK_RB);
    await as("authenticated", WORKER, FORGE);
    expect(await status()).toBe("completed");
  });
});

describe("WM-LIVE-08 Closing OTP column lock", () => {
  beforeEach(() => setup(LOCK, COL));
  test("assigned worker cannot read completion_otp, even with select *", async () => {
    await expect(as("authenticated", WORKER, `SELECT completion_otp FROM bookings`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", WORKER, `SELECT * FROM bookings`)).rejects.toThrow(/permission denied/);
  });
  test("anon cannot read completion_otp", async () => {
    await expect(as("anon", null, `SELECT completion_otp FROM bookings`)).rejects.toThrow(/permission denied/);
  });
  test("worker still reads the other booking columns", async () => {
    const r = await as<{ status: string }>("authenticated", WORKER, `SELECT id, status, otp_verified_at FROM bookings`);
    expect(r.rows[0].status).toBe("started");
  });
  test("customer rating-to-reveal still returns the code", async () => {
    const r = await as<{ j: { completion_otp: string } }>("authenticated", CUSTOMER, `SELECT submit_worker_rating_verified('${CUSTOMER}','${B}',5) j`);
    expect(r.rows[0].j.completion_otp).toBe("1234");
  });
  test("worker cannot use rating-to-reveal for someone else's booking", async () => {
    const r = await as<{ j: { error: string } }>("authenticated", WORKER, `SELECT submit_worker_rating_verified('${WORKER}','${B}',5) j`);
    expect(r.rows[0].j.error).toBe("not_your_booking");
  });
  test("admin reads the code through the admin RPC; workers are refused", async () => {
    const r = await as<{ c: string }>("authenticated", ADMIN, `SELECT admin_get_booking_completion_otp('${B}') c`);
    expect(r.rows[0].c).toBe("1234");
    await expect(as("authenticated", WORKER, `SELECT admin_get_booking_completion_otp('${B}')`)).rejects.toThrow(/Admin access/);
  });
  test("server verification still completes (service_role keeps full access)", async () => {
    expect((await as("service_role", null, EDGE_COMPLETE)).rows.length).toBe(1);
    expect(await payouts()).toBe(1);
  });
  test("rollback restores table-wide read", async () => {
    await db.exec(COL_RB);
    const r = await as<{ completion_otp: string }>("authenticated", WORKER, `SELECT completion_otp FROM bookings`);
    expect(r.rows[0].completion_otp).toBe("1234");
  });
});
