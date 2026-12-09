// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { sanitizeWorkerUpdate } from "@/lib/workerProfileColumns";

const SQL = readFileSync(resolve(__dirname, "../../../docs/worker-profile-guard-2026-12-09/001_worker_protected_fields.sql"), "utf8");
const ROLLBACK = readFileSync(resolve(__dirname, "../../../docs/worker-profile-guard-2026-12-09/001_rollback.sql"), "utf8");
let db: PGlite;
const W = "11111111-1111-1111-1111-111111111111";

async function as(role: "authenticated" | "service_role", sql: string, admin = false) {
  await db.exec("RESET ROLE");
  await db.exec(`SELECT set_config('test.admin', '${admin ? "yes" : "no"}', false)`);
  await db.exec(`SET ROLE ${role}`);
  return db.query(sql);
}

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('test.admin', true) = 'yes' $$;
    CREATE TABLE public.workers(id uuid PRIMARY KEY, user_id text, phone text, approval_status text, is_blocked boolean,
      payout_ready boolean, rating numeric, priority_score numeric, rating_bucket text, photo_url text, is_available boolean);
    GRANT USAGE ON SCHEMA public TO authenticated, service_role;
    GRANT SELECT, UPDATE ON public.workers TO authenticated, service_role;
    INSERT INTO public.workers VALUES ('${W}', '${W}', '+910000000000', 'pending', true, false, 3, 10, 'low', null, false);
  `);
  await db.exec(SQL);
});

describe("staged worker profile guard", () => {
  for (const [col, val] of [["approval_status", "'approved'"], ["is_blocked", "false"], ["payout_ready", "true"],
    ["rating", "5"], ["priority_score", "999"], ["rating_bucket", "'top'"], ["user_id", "'other'"], ["phone", "'+919999999999'"]]) {
    it(`worker session cannot change ${col}`, async () => {
      await expect(as("authenticated", `UPDATE public.workers SET ${col} = ${val} WHERE id = '${W}'`)).rejects.toThrow(`WORKER_FIELD_PROTECTED:${col}`);
    });
  }
  it("worker session can still change its own ordinary fields", async () => {
    await as("authenticated", `UPDATE public.workers SET photo_url = 'p.jpg', is_available = true WHERE id = '${W}'`);
    expect((await db.query<{ photo_url: string }>("SELECT photo_url FROM public.workers")).rows[0].photo_url).toBe("p.jpg");
  });
  it("admins and server code are unaffected", async () => {
    await as("authenticated", `UPDATE public.workers SET approval_status = 'approved' WHERE id = '${W}'`, true);
    await as("service_role", `UPDATE public.workers SET is_blocked = false WHERE id = '${W}'`);
    const r = (await db.query<{ approval_status: string; is_blocked: boolean }>("SELECT approval_status, is_blocked FROM public.workers")).rows[0];
    expect(r).toEqual({ approval_status: "approved", is_blocked: false });
  });
  it("rollback removes the guard", async () => {
    await db.exec("RESET ROLE"); await db.exec(ROLLBACK);
    await as("authenticated", `UPDATE public.workers SET rating = 5 WHERE id = '${W}'`);
  });
});

describe("app-side update filter", () => {
  it("drops protected fields before any worker update is sent", () => {
    const out = sanitizeWorkerUpdate({ full_name: "A", approval_status: "approved", is_blocked: false, payout_ready: true, rating: 5, priority_score: 1, user_id: "x", id: "y", phone: "1" });
    expect(out).toEqual({ full_name: "A" });
  });
});
