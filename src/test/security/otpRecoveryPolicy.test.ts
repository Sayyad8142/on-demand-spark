// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { setup, db, as, WORKER, OTHER, ADMIN, B, LOCK, COL, ATTEMPTS, status, payouts } from "./closingOtpModel";
const dir = "docs/otp-recovery-2026-12-17";
const file = (name: string) => readFileSync(`${dir}/${name}`, "utf8");
const fixtures = `
CREATE SCHEMA extensions;
CREATE FUNCTION extensions.gen_random_bytes(int) RETURNS bytea LANGUAGE sql AS $$ SELECT decode(repeat('00',$1),'hex') $$;
CREATE FUNCTION extensions.pgp_sym_encrypt(text,text) RETURNS bytea LANGUAGE sql AS $$ SELECT convert_to($1,'utf8') $$;
CREATE FUNCTION _start_otp_hash(text,text) RETURNS text LANGUAGE sql AS $$ SELECT $1||$2 $$;
CREATE FUNCTION _start_otp_key() RETURNS text LANGUAGE sql AS $$ SELECT 'isolated-fixture' $$;
CREATE TABLE start_otp_config(id boolean,enabled boolean,max_attempts int,min_seconds_between_attempts int,ttl_minutes int);
INSERT INTO start_otp_config VALUES(true,true,5,3,720);
CREATE TABLE booking_start_otps(booking_id uuid PRIMARY KEY,code_hash text,code_salt text,code_enc bytea,issued_for_worker_id uuid,
 issued_at timestamptz,expires_at timestamptz,attempts int NOT NULL DEFAULT 0,last_attempt_at timestamptz,locked_at timestamptz,
 verified_at timestamptz,verified_by_worker_id uuid,updated_at timestamptz);
CREATE TABLE start_otp_releases(booking_id uuid PRIMARY KEY,released_by uuid,reason text,released_at timestamptz DEFAULT now());
`;
let seq = 0;
const request = () => `00000000-0000-4000-8000-${String(++seq).padStart(12,"0")}`;
const verify = async (stage: string, code = "0000", id: string | null = request(), worker = WORKER) => {
  const sql = stage === "start" ? `SELECT verify_start_otp_request('${B}','${code}',${id ? `'${id}'` : "NULL"}) v`
    : `SELECT _closing_otp_verify_and_complete_request('${B}','${worker}','${code}',${id ? `'${id}'` : "NULL"}) v`;
  return (await as<{ v: Record<string, any> }>(stage === "start" ? "authenticated" : "service_role",stage === "start" ? worker : null,sql)).rows[0].v;
};
const advance = async (seconds = 3) => db.exec(`UPDATE otp_attempt_policy SET last_attempt_at=last_attempt_at-interval '${seconds} seconds',locked_until=locked_until-interval '${seconds} seconds'; UPDATE booking_start_otps SET last_attempt_at=last_attempt_at-interval '${seconds} seconds';`);
const count = async (stage: string) => (await db.query<{ n: number }>(`SELECT lifetime_count n FROM otp_attempt_policy WHERE booking_id='${B}' AND stage='${stage}'`)).rows[0]?.n ?? 0;
beforeAll(async () => {
  await setup(LOCK,COL,ATTEMPTS,fixtures);
  for (const n of ["_closing_otp_verify_and_complete","admin_reset_closing_otp_attempts"]) await db.exec(file(`baseline/${n}.sql`));
  for (const n of ["verify_start_otp","_issue_start_otp","admin_reset_start_otp","admin_release_start_otp"]) await db.exec(file(`baseline/${n}.sql`));
  // Legacy locked record imported without silently unlocking it.
  await db.exec(`INSERT INTO booking_start_otps(booking_id,attempts,locked_at) VALUES('${B}',5,now());`);
  await db.exec(file("001_policy.sql"));
  expect((await db.query<{ held: boolean }>(`SELECT legacy_hold held FROM otp_attempt_policy WHERE booking_id='${B}' AND stage='start'`)).rows[0].held).toBe(true);
});
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec(`TRUNCATE otp_attempt_policy,otp_verification_receipts,otp_admin_reset_log,closing_otp_attempts,closing_otp_attempt_log,worker_payouts,booking_start_otps;
  UPDATE bookings SET status='assigned',worker_id='${WORKER}',start_otp_required=true,started_at=NULL,completion_otp='1234',completed_at=NULL,otp_verified_at=NULL;
  INSERT INTO booking_start_otps(booking_id,code_hash,code_salt,issued_for_worker_id,expires_at) VALUES('${B}','1234salt','salt','${WORKER}',now()+interval '12 hours');`);
});
describe.each(["start","end"])("%s OTP staged production verifier",stage => {
  beforeEach(async () => { if (stage === "end") await db.exec("UPDATE bookings SET status='started',started_at=now()"); });
  it("correct first attempt verifies without a wrong guess",async () => {
    expect(await verify(stage,"1234")).toMatchObject(stage === "start" ? {success:true} : {ok:true,completed:true});
    expect(await count(stage)).toBe(0);
  });
  it("wrong 1–5, refuses correct while locked, unlocks after five minutes, wrong 6–10 then permanently refuses",async () => {
    for(let i=1;i<=5;i++){ const v=await verify(stage); expect(v.attempts_remaining).toBe(5-i); if(i===5){ expect(v.retry_after_seconds).toBe(300); expect(v.permanent_locked).toBe(false); } await advance(); }
    expect((await verify(stage,"1234")).code).toBe(stage==="start"?"LOCKED":"OTP_LOCKED");
    expect(await count(stage)).toBe(5);
    await advance(300);
    for(let i=6;i<=10;i++){ const v=await verify(stage); expect(v.attempts_remaining).toBe(10-i); if(i===10)expect(v.permanent_locked).toBe(true); await advance(); }
    await advance(3600);
    expect((await verify(stage,"1234")).permanent_locked).toBe(true); expect(await count(stage)).toBe(10);
  });
  it("correct after temporary expiry succeeds and clears counters",async () => {
    for(let i=0;i<5;i++){await verify(stage);await advance();} await advance(300);
    expect(await verify(stage,"1234")).toMatchObject(stage==="start"?{success:true}:{ok:true}); expect(await count(stage)).toBe(0);
  });
  it("duplicate request after timeout and restart is counted once, even past spacing interval",async () => {
    const id=request(); const first=await verify(stage,"0000",id);await advance(10);
    expect(await verify(stage,"1234",id)).toEqual(first);expect(await count(stage)).toBe(1);
  });
  it("three-second spacing and malformed/unauthorized requests never consume guesses",async () => {
    await verify(stage); expect((await verify(stage)).code).toBe(stage==="start"?"TOO_FAST":"OTP_TOO_FAST"); expect(await count(stage)).toBe(1);
    await advance(); await verify(stage,"12");await verify(stage,"1234",request(),OTHER);expect(await count(stage)).toBe(1);
  });
  it("Admin independently resets with mandatory reason, previous count and identity audit; no status change",async () => {
    for(let i=0;i<10;i++){await verify(stage);await advance(i===4?300:3);}
    const previous=await status();
    await expect(as("authenticated",WORKER,`SELECT admin_reset_otp_attempts('${B}','${stage}','Customer confirmed code')`)).rejects.toThrow(/Admin access/);
    expect((await as<{v:any}>("authenticated",ADMIN,`SELECT admin_reset_otp_attempts('${B}','${stage}','') v`)).rows[0].v.code).toBe("REASON_REQUIRED");
    await as("authenticated",ADMIN,`SELECT admin_reset_otp_attempts('${B}','${stage}','Customer confirmed code')`);
    expect(await status()).toBe(previous);expect(await count(stage)).toBe(0);
    const audit=(await db.query<any>(`SELECT admin_uid,reason,previous_attempt_count FROM otp_admin_reset_log`)).rows[0];
    expect(audit).toEqual({admin_uid:ADMIN,reason:"Customer confirmed code",previous_attempt_count:10});
    expect(await verify(stage,"1234")).toMatchObject(stage==="start"?{success:true}:{ok:true});
  });
  it("server exceptions roll back the attempt and receipt atomically",async () => {
    await db.exec(`CREATE FUNCTION fail_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated server failure'; END $$; CREATE TRIGGER fail_receipt BEFORE INSERT ON otp_verification_receipts FOR EACH ROW EXECUTE FUNCTION fail_receipt();`);
    try {await expect(verify(stage)).rejects.toThrow(/isolated server failure/);expect(await count(stage)).toBe(0);}
    finally {await db.exec("DROP TRIGGER fail_receipt ON otp_verification_receipts;DROP FUNCTION fail_receipt();");}
  });
});
it("Start reissue and reassignment preserve booking-level maximum; old signatures enforce it",async () => {
  for(let i=0;i<10;i++){await verify("start");await advance(i===4?300:3);}
  await as("service_role",null,`SELECT _issue_start_otp('${B}','${OTHER}')`);
  await db.exec(`UPDATE bookings SET worker_id='${OTHER}'`);
  expect(await count("start")).toBe(10);
  expect((await as<{v:any}>("authenticated",OTHER,`SELECT verify_start_otp('${B}','0000') v`)).rows[0].v.permanent_locked).toBe(true);
});
it("independent counters and status only visible to current assigned worker",async () => {
  await verify("start");await db.exec("UPDATE bookings SET status='started',started_at=now()");await verify("end");
  expect(await count("start")).toBe(1);expect(await count("end")).toBe(1);
  expect((await as<{v:any}>("authenticated",OTHER,`SELECT get_my_otp_attempt_status('${B}','start') v`)).rows[0].v.code).toBe("NOT_ASSIGNED");
  await expect(as("anon",null,`SELECT get_my_otp_attempt_status('${B}','start')`)).rejects.toThrow(/permission denied/);
  for(const table of ["otp_attempt_policy","otp_verification_receipts","otp_admin_reset_log"])await expect(as("authenticated",WORKER,`SELECT * FROM ${table}`)).rejects.toThrow(/permission denied/);
  await expect(as("authenticated",WORKER,`SELECT _closing_otp_verify_and_complete_request('${B}','${WORKER}','1234',NULL)`)).rejects.toThrow(/permission denied/);
});
it("legacy End signature enforces five minutes and preserves Start prerequisite and payout idempotency",async () => {
  expect((await verify("end","1234")).code).toBe("START_NOT_VERIFIED");
  await verify("start","1234");
  for(let i=0;i<5;i++){await verify("end");await advance();}
  expect((await as<{v:any}>("service_role",null,`SELECT _closing_otp_verify_and_complete('${B}','${WORKER}','1234') v`)).rows[0].v.code).toBe("OTP_LOCKED");
  await advance(300);await verify("end","1234");await verify("end","1234");expect(await payouts()).toBe(1);
});
it("legacy locked Start holds and expiry remain, unreasoned Admin reset cannot bypass",async () => {
  await db.exec(`INSERT INTO otp_attempt_policy(booking_id,stage,lifetime_count,failed_count,legacy_hold) VALUES('${B}','start',5,5,true);UPDATE booking_start_otps SET expires_at=now()-interval '1 minute';`);
  expect((await verify("start","1234")).permanent_locked).toBe(true);
  expect((await as<{v:any}>("authenticated",ADMIN,`SELECT admin_reset_start_otp('${B}') v`)).rows[0].v.code).toBe("REASON_REQUIRED");
  await as("authenticated",ADMIN,`SELECT admin_reset_start_otp('${B}','Customer confirmed code')`);
  expect((await verify("start","1234")).code).toBe("EXPIRED");
});
it("rollback restores original functions without deleting audit or receipt history",async () => {
  await verify("start");await db.exec(file("ROLLBACK.sql"));
  expect((await db.query<{n:number}>("SELECT count(*)::int n FROM otp_verification_receipts")).rows[0].n).toBe(1);
  expect((await db.query<{def:string}>("SELECT pg_get_functiondef('verify_start_otp(uuid,text)'::regprocedure) def")).rows[0].def).toContain("o.attempts >= c.max_attempts");
});
