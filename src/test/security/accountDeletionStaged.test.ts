// @vitest-environment node
// Executes the actual staged W09-06 SQL against isolated in-memory Postgres.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const MIGRATION = readFileSync(resolve(__dirname, "../../../docs/account-deletion-2026-12-09/001_account_deletion_requests.sql"), "utf8");
const ROLLBACK = readFileSync(resolve(__dirname, "../../../docs/account-deletion-2026-12-09/001_rollback.sql"), "utf8");
const WORKER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";
const BOOKING = "44444444-4444-4444-4444-444444444444";
const PAYOUT = "55555555-5555-5555-5555-555555555555";
let db: PGlite;

async function as<T = unknown>(uid: string, sql: string, admin = false) {
  await db.exec("RESET ROLE");
  await db.exec("SET ROLE authenticated");
  await db.exec(`SELECT set_config('test.uid', '${uid}', false), set_config('test.admin', '${admin ? "yes" : "no"}', false)`);
  return db.query<T>(sql);
}
const request = (uid = WORKER) => as<{ result: Record<string, unknown> }>(uid, "SELECT public.request_worker_account_deletion() AS result");
const result = async (uid = WORKER) => (await request(uid)).rows[0].result as Record<string, unknown>;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE public.workers(id uuid PRIMARY KEY, user_id text);
    CREATE TABLE public.bookings(id uuid PRIMARY KEY, worker_id uuid, status text);
    CREATE TABLE public.worker_payouts(id uuid PRIMARY KEY, worker_id uuid, status text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('test.admin', true) = 'yes' $$;
    GRANT USAGE ON SCHEMA public TO authenticated, service_role;
    GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
    GRANT SELECT ON public.workers, public.bookings, public.worker_payouts TO authenticated;
    INSERT INTO public.workers VALUES ('${WORKER}', '${WORKER}'), ('${OTHER}', '${OTHER}');
  `);
  await db.exec(MIGRATION);
});

describe("staged secure account deletion requests", () => {
  it("creates one pending own-account request and never reports immediate deletion", async () => {
    expect(await result()).toMatchObject({ success: true, outcome: "requested", status: "pending" });
    expect(await result()).toMatchObject({ success: true, outcome: "already_requested", status: "pending" });
    await db.exec("RESET ROLE");
    const count = await db.query<{ n: number }>("SELECT count(*)::int n FROM public.worker_account_deletion_requests");
    expect(count.rows[0].n).toBe(1);
  });

  it("another account cannot read, request or change this request", async () => {
    await result();
    expect(await result(OTHER)).toMatchObject({ outcome: "requested" }); // only OTHER's own request
    const visible = await as(OTHER, "SELECT id FROM public.worker_account_deletion_requests");
    expect(visible.rows).toEqual([]);
    await expect(as(OTHER, "DELETE FROM public.worker_account_deletion_requests")).rejects.toThrow(/permission denied/);
  });

  it("an active booking blocks the request", async () => {
    await db.exec(`INSERT INTO public.bookings VALUES ('${BOOKING}', '${WORKER}', 'accepted')`);
    expect(await result()).toEqual({ success: false, error: "active_booking" });
  });

  it.each(["pending", "processing", "failed", "on_hold"])("%s payout blocks the request", async status => {
    await db.exec(`INSERT INTO public.worker_payouts VALUES ('${PAYOUT}', '${WORKER}', '${status}')`);
    expect(await result()).toEqual({ success: false, error: "outstanding_earnings" });
  });

  it("paid earnings do not block, but Admin approval rechecks new active work", async () => {
    await db.exec(`INSERT INTO public.worker_payouts VALUES ('${PAYOUT}', '${WORKER}', 'paid')`);
    expect(await result()).toMatchObject({ outcome: "requested" });
    await db.exec("RESET ROLE");
    await db.exec(`INSERT INTO public.bookings VALUES ('${BOOKING}', '${WORKER}', 'started')`);
    await expect(as(WORKER, "SELECT public.admin_review_worker_account_deletion((SELECT id FROM public.worker_account_deletion_requests WHERE worker_id = auth.uid()), 'approved', 'worker requested')"))
      .rejects.toThrow(/Admin access/);
    await db.exec("RESET ROLE");
    expect((await as<{ admin: boolean }>(ADMIN, "SELECT public.is_admin() AS admin", true)).rows[0].admin).toBe(true);
    await db.exec("RESET ROLE");
    const review = await as<{ result: Record<string, unknown> }>(ADMIN, `SELECT public.admin_review_worker_account_deletion((SELECT id FROM public.worker_account_deletion_requests WHERE worker_id = '${WORKER}'), 'approved', 'worker requested') AS result`, true);
    expect(review.rows[0].result).toEqual({ success: false, error: "active_booking" });
  });

  it("rollback removes the request API and table", async () => {
    await db.exec(ROLLBACK);
    await expect(db.query("SELECT public.request_worker_account_deletion()")).rejects.toThrow(/does not exist/);
    await expect(db.query("SELECT * FROM public.worker_account_deletion_requests")).rejects.toThrow(/does not exist/);
  });
});
