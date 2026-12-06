// Shared offline model of the live bookings rules (read-only from production, 2026-12-06).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const dir = resolve(__dirname, "../../../docs/security-fixes-2026-12-06/closing-otp");
export const LOCK = readFileSync(`${dir}/001_completion_lock.sql`, "utf8");
export const LOCK_RB = readFileSync(`${dir}/001_completion_lock_ROLLBACK.sql`, "utf8");
export const COL = readFileSync(`${dir}/002_completion_otp_column_lock.sql`, "utf8");
export const COL_RB = readFileSync(`${dir}/002_completion_otp_column_lock_ROLLBACK.sql`, "utf8");
export const ATTEMPTS = readFileSync(`${dir}/003_closing_otp_attempt_protection.sql`, "utf8");
export const ATTEMPTS_RB = readFileSync(`${dir}/003_closing_otp_attempt_protection_ROLLBACK.sql`, "utf8");

export const WORKER = "11111111-1111-1111-1111-111111111111";
export const CUSTOMER = "22222222-2222-2222-2222-222222222222";
export const ADMIN = "33333333-3333-3333-3333-333333333333";
export const OTHER = "44444444-4444-4444-4444-444444444444";
export const B = "aaaaaaaa-0000-0000-0000-000000000001";

export const BASE = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE user_roles(user_id uuid, role text);
CREATE TABLE workers(id uuid primary key, user_id text);
CREATE TABLE bookings(id uuid primary key, user_id uuid, worker_id uuid, status text, price_inr int,
  completion_otp text, completion_source text, completed_by text, otp_verified_at timestamptz,
  completed_at timestamptz, updated_at timestamptz, notes text,
  worker_collected_payment boolean NOT NULL DEFAULT false,
  start_otp_required boolean NOT NULL DEFAULT false, started_at timestamptz);
CREATE TABLE booking_events(id bigserial, booking_id uuid not null, type text not null, meta jsonb, created_at timestamptz not null default now());
CREATE TABLE worker_payouts(booking_id uuid unique, worker_id uuid, amount int);
CREATE TABLE worker_ratings(booking_id uuid unique, worker_id uuid, user_id uuid, rating int);
CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
 $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role='admin') $$;
CREATE FUNCTION get_profile_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT auth.uid() $$;
CREATE FUNCTION guard_booking_completion_source() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF COALESCE(NEW.completion_source,'') NOT IN ('otp','admin') THEN RAISE EXCEPTION 'source'; END IF;
    IF NEW.completion_source='otp' AND (NEW.completed_by<>'worker' OR NEW.otp_verified_at IS NULL) THEN RAISE EXCEPTION 'otp'; END IF;
  END IF; RETURN NEW; END $$;
CREATE TRIGGER trg_guard_booking_completion_source BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION guard_booking_completion_source();
CREATE FUNCTION pay() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN INSERT INTO worker_payouts VALUES (NEW.id, NEW.worker_id, NEW.price_inr) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER trg_pay_a AFTER UPDATE OF status ON bookings FOR EACH ROW
 WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' AND NEW.worker_id IS NOT NULL) EXECUTE FUNCTION pay();
CREATE TRIGGER trg_pay_b AFTER UPDATE ON bookings FOR EACH ROW
 WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.worker_id IS NOT NULL) EXECUTE FUNCTION pay();
CREATE TRIGGER trg_pay_collection AFTER UPDATE OF worker_collected_payment ON bookings FOR EACH ROW
 WHEN (NEW.status='completed' AND OLD.status='completed' AND NEW.worker_collected_payment=true
   AND OLD.worker_collected_payment IS DISTINCT FROM true AND NEW.worker_id IS NOT NULL) EXECUTE FUNCTION pay();
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_sel ON bookings FOR SELECT USING (user_id=get_profile_id());
CREATE POLICY wrk_sel ON bookings FOR SELECT USING (EXISTS (SELECT 1 FROM workers w WHERE w.id=bookings.worker_id AND w.user_id=auth.uid()::text));
CREATE POLICY adm_sel ON bookings FOR SELECT USING (auth.uid() IS NOT NULL AND is_admin());
CREATE POLICY adm_upd ON bookings FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL AND is_admin());
CREATE POLICY own_upd ON bookings FOR UPDATE USING (user_id=get_profile_id());
CREATE POLICY wrk_upd ON bookings FOR UPDATE USING (EXISTS (SELECT 1 FROM workers w WHERE w.id=bookings.worker_id AND w.user_id=auth.uid()::text));
CREATE POLICY own_ins ON bookings FOR INSERT WITH CHECK (user_id=get_profile_id());
GRANT SELECT ON workers, user_roles TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON bookings TO anon, authenticated;
GRANT ALL ON bookings, worker_payouts, booking_events, worker_ratings TO service_role;
CREATE FUNCTION update_booking_status(p uuid, s text) RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ UPDATE bookings SET status=s WHERE id=p $$;
GRANT EXECUTE ON FUNCTION update_booking_status(uuid,text) TO authenticated;
CREATE FUNCTION admin_complete_booking_with_otp(p uuid, o text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN IF NOT is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF (SELECT completion_otp FROM bookings WHERE id=p) <> o THEN RETURN '{"success":false}'; END IF;
 UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now(), completed_at=now() WHERE id=p;
 RETURN '{"success":true}'; END $$;
-- rating-to-reveal (shape of live submit_worker_rating_verified)
CREATE FUNCTION submit_worker_rating_verified(p_profile uuid, p_booking uuid, p_rating int) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE b bookings%ROWTYPE; code text;
BEGIN SELECT * INTO b FROM bookings WHERE id=p_booking;
 IF b.user_id IS DISTINCT FROM p_profile THEN RETURN '{"error":"not_your_booking"}'; END IF;
 INSERT INTO worker_ratings VALUES (b.id,b.worker_id,p_profile,p_rating) ON CONFLICT DO NOTHING;
 IF b.status IN ('started','in_progress') AND b.otp_verified_at IS NULL THEN code := b.completion_otp; END IF;
 RETURN jsonb_build_object('ok',true,'completion_otp',code); END $$;
GRANT EXECUTE ON FUNCTION submit_worker_rating_verified(uuid,uuid,int), admin_complete_booking_with_otp(uuid,text) TO authenticated;
INSERT INTO workers VALUES ('${WORKER}', '${WORKER}'), ('${OTHER}', '${OTHER}');
INSERT INTO user_roles VALUES ('${ADMIN}','admin');
INSERT INTO bookings(id,user_id,worker_id,status,price_inr,completion_otp) VALUES ('${B}','${CUSTOMER}','${WORKER}','started',400,'1234');
`;

export const FORGE = `UPDATE bookings SET status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now() WHERE id='${B}'`;
// Exactly what complete-booking-with-otp (service_role) does after verifying the OTP.
export const EDGE_COMPLETE = `UPDATE bookings SET status='completed', completed_at=now(), completed_by='worker', completion_source='otp', otp_verified_at=now()
  WHERE id='${B}' AND worker_id='${WORKER}' AND status IN ('assigned','accepted','on_the_way','started') RETURNING id`;

export let db: PGlite;
export type Role = "anon" | "authenticated" | "service_role";
export async function as<T = Record<string, unknown>>(role: Role, sub: string | null, sql: string) {
  const claims = JSON.stringify(sub ? { role, sub } : { role });
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try { return await db.query<T>(sql); } finally { await db.exec("RESET ROLE; SELECT set_config('request.jwt.claims','',false);"); }
}
export const status = async () => (await db.query<{ status: string }>(`SELECT status FROM bookings WHERE id='${B}'`)).rows[0].status;
export const payouts = async () => (await db.query<{ n: number }>(`SELECT count(*)::int n FROM worker_payouts`)).rows[0].n;

export async function setup(...sql: string[]) {
  db = new PGlite();
  await db.exec(BASE);
  for (const s of sql) await db.exec(s);
}
