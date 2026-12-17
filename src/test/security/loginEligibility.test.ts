// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SQL = readFileSync("docs/login-account-precheck-2026-12-17/001_login_eligibility.sql", "utf8");
const ROLLBACK = readFileSync("docs/login-account-precheck-2026-12-17/ROLLBACK.sql", "utf8");
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
let db: PGlite;

async function as<T = Record<string, unknown>>(uid: string | null, phone: string | null, sql: string, role = uid ? "authenticated" : "anon") {
  const claims = JSON.stringify(uid ? { sub: uid, phone, role } : { role });
  await db.exec(`SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return (await db.query<T>(sql)).rows; }
  finally { await db.exec("RESET ROLE; SELECT set_config('request.jwt.claims', '', false);"); }
}
const pre = async (phone: string) => (await as<{ r: Record<string, unknown> }>(null, null, `SELECT public.check_worker_login_eligibility('${phone}') r`))[0].r;
const own = async (uid: string | null, phone: string | null) => (await as<{ r: Record<string, unknown> }>(uid, phone, "SELECT public.get_my_login_eligibility() r"))[0].r;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(current_setting('request.jwt.claims', true),'')::jsonb $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
    CREATE TABLE public.workers(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone text NOT NULL, user_id text,
      is_blocked boolean NOT NULL DEFAULT false, is_active boolean NOT NULL DEFAULT true,
      approval_status text NOT NULL DEFAULT 'approved', deleted_at timestamptz
    );
    CREATE FUNCTION public.verified_worker_phone_matches(_phone text) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT auth.uid() IS NOT NULL AND '+' || regexp_replace(coalesce(auth.jwt()->>'phone',''),'[^0-9]','','g') = _phone $$;
    INSERT INTO public.workers(phone,user_id) VALUES
      ('+919876543210','${A}'), ('9876543211','${B}'),
      ('+919876543212','33333333-3333-4333-8333-333333333333');
    UPDATE public.workers SET is_blocked=true WHERE phone='+919876543212';
    INSERT INTO public.workers(phone,user_id,approval_status) VALUES
      ('+919876543213','44444444-4444-4444-8444-444444444444','suspended'),
      ('+919876543214','55555555-5555-4555-8555-555555555555','pending_approval'),
      ('+919876543215','66666666-6666-4666-8666-666666666666','rejected'),
      ('+919876543216','77777777-7777-4777-8777-777777777777','approved');
    UPDATE public.workers SET deleted_at=now() WHERE phone='+919876543216';
    INSERT INTO public.workers(phone,user_id) VALUES
      ('+919876543217','88888888-8888-4888-8888-888888888888'),
      ('+919876543218','99999999-9999-4999-8999-999999999999');
    UPDATE public.workers SET is_blocked=true WHERE phone='+919876543218';
    INSERT INTO public.workers(phone,user_id) VALUES ('+919876543218',NULL);
  `);
  await db.exec(SQL);
});
afterEach(async () => { await db.close(); });

describe("staged login eligibility — isolated PostgreSQL", () => {
  it("returns only minimal eligible/not-registered statuses to anonymous callers", async () => {
    expect(await pre("+919876543210")).toEqual({ contract_version: 1, status: "eligible" });
    expect(await pre("+919000000000")).toEqual({ contract_version: 1, status: "not_registered" });
    expect(await pre("+919876543216")).toEqual({ contract_version: 1, status: "not_registered" });
  });

  it("accepts legacy storage and +91/10-digit inputs but rejects malformed numbers", async () => {
    expect(await pre("9876543211")).toEqual({ contract_version: 1, status: "eligible" });
    expect(await pre("+91 98765 43211")).toEqual({ contract_version: 1, status: "eligible" });
    await expect(pre("12345")).rejects.toThrow(/invalid_phone/);
  });

  it("blocks and suspends without conflating pending/rejected approval with login suspension", async () => {
    expect(await pre("+919876543212")).toEqual({ contract_version: 1, status: "restricted" });
    expect(await pre("+919876543213")).toEqual({ contract_version: 1, status: "restricted" });
    expect(await pre("+919876543214")).toEqual({ contract_version: 1, status: "eligible" });
    expect(await pre("+919876543215")).toEqual({ contract_version: 1, status: "eligible" });
  });

  it("fails closed when a duplicate normalized phone group includes a restricted row", async () => {
    expect(await pre("+919876543218")).toEqual({ contract_version: 1, status: "restricted" });
  });

  it("uses only the verified own session after OTP and allows no anonymous recheck", async () => {
    expect(await own(A, "+919876543210")).toEqual({ contract_version: 1, status: "eligible" });
    await expect(own(null, null)).rejects.toThrow(/permission denied/);
    await expect(as(null, null, "SELECT public.get_my_login_eligibility()", "authenticated")).rejects.toThrow(/verified_phone_required/);
    const grants = await db.query<{ precheck: boolean; recheck: boolean }>(`SELECT
      has_function_privilege('anon','public.check_worker_login_eligibility(text)','execute') precheck,
      has_function_privilege('anon','public.get_my_login_eligibility()','execute') recheck`);
    expect(grants.rows[0]).toEqual({ precheck: true, recheck: false });
  });

  it("distinguishes recovery from unregistered and never relinks by phone", async () => {
    const other = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    expect(await own(other, "+919876543217")).toEqual({ contract_version: 1, status: "recovery_required" });
    expect(await own(other, "+919000000000")).toEqual({ contract_version: 1, status: "not_registered" });
    const rows = await db.query<{ user_id: string | null }>("SELECT user_id FROM public.workers WHERE phone='+919876543217'");
    expect(rows.rows[0].user_id).toBe("88888888-8888-4888-8888-888888888888");
  });

  it("revalidates a worker who becomes restricted after the OTP was sent", async () => {
    await db.query("UPDATE public.workers SET is_blocked=true WHERE user_id=$1", [A]);
    expect(await own(A, "+919876543210")).toEqual({ contract_version: 1, status: "restricted" });
  });

  it("refuses a stale own linkage whose stored phone differs from the verified phone", async () => {
    expect(await own(A, "+919000000000")).toEqual({ contract_version: 1, status: "recovery_required" });
  });

  it("rolls back only the additive functions and can reinstall cleanly", async () => {
    await db.exec(ROLLBACK);
    const gone = await db.query<{ n: number }>(`SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname IN ('check_worker_login_eligibility','get_my_login_eligibility')`);
    expect(gone.rows[0].n).toBe(0);
    expect((await db.query<{ n: number }>("SELECT count(*)::int n FROM public.workers")).rows[0].n).toBe(10);
    await db.exec(SQL);
    expect(await pre("+919876543210")).toEqual({ contract_version: 1, status: "eligible" });
  });
});
