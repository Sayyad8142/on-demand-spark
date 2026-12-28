// @vitest-environment node
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {beforeAll,afterAll,describe,it,expect} from 'vitest';
let db:PGlite;
const actor='11111111-1111-4111-8111-111111111111',worker='22222222-2222-4222-8222-222222222222';
beforeAll(async()=>{
 db=new PGlite();await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE SCHEMA auth;CREATE SCHEMA rpd_private;CREATE SCHEMA onboarding_private;
 CREATE TABLE onboarding_private.controls(id boolean,enabled boolean,privacy_certified boolean,pilot_actor uuid,creation_limit integer);
 INSERT INTO onboarding_private.controls VALUES(true,true,true,'${actor}',1);
 CREATE FUNCTION public.rpd_onboarding_authorize(p_actor uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM onboarding_private.controls WHERE enabled AND privacy_certified AND pilot_actor=p_actor)$$;
 CREATE TABLE rpd_private.sessions(actor_id uuid,creation_burned_at timestamptz);
 CREATE TABLE auth.users(id uuid,phone text,phone_confirmed_at timestamptz);
 CREATE TABLE public.workers(id uuid,user_id text,phone text,deleted_at timestamptz,is_active boolean,is_available boolean,payout_ready boolean,approval_status text);
 CREATE TABLE onboarding_private.drafts(actor_id uuid,worker_id uuid,phone text,state text);
 CREATE TABLE rpd_private.settings(id boolean,enabled boolean,bank_apply_enabled boolean);
 CREATE FUNCTION public.worker_provider_operation_allowed(text,text) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.provider_on',true)='true'$$;
 SELECT set_config('test.provider_on','false',false);SELECT set_config('didi.approved_isolated_staging','mandatory-bank-v1',false);
 INSERT INTO auth.users VALUES('${actor}','919876543210',now());
 INSERT INTO workers VALUES('${worker}','${actor}','+919876543210',NULL,false,false,false,'pending_approval');
 INSERT INTO onboarding_private.drafts VALUES('${actor}','${worker}','+919876543210','draft');
 INSERT INTO rpd_private.settings VALUES(true,false,false);`);
 await db.exec(readFileSync('docs/worker-admin-compatibility-2026-12-28/admin-candidate/006-readiness.sql','utf8'));
});
afterAll(async()=>{await db?.close();});
const ready=async(id=actor)=>(await db.query<{r:boolean}>(`SELECT rpd_onboarding_verification_capability('${id}') r`)).rows[0].r;
describe('read-only own-draft verification capability',()=>{
 it('disabled policy cannot advertise readiness',async()=>{expect(await ready()).toBe(false);});
 it('enabled policy and inactive verified own draft can advertise readiness without changing workers',async()=>{await db.exec('UPDATE rpd_private.settings SET enabled=true');expect(await ready()).toBe(false);await db.exec('UPDATE rpd_private.settings SET bank_apply_enabled=true');expect(await ready()).toBe(true);expect((await db.query<{active:boolean}>('SELECT is_active active FROM workers')).rows[0].active).toBe(false);});
 it('another actor cannot use the draft',async()=>{expect(await ready(worker)).toBe(false);});
 it('provider registration ON denies readiness',async()=>{await db.exec("SELECT set_config('test.provider_on','true',false)");try{expect(await ready()).toBe(false);}finally{await db.exec("SELECT set_config('test.provider_on','false',false)");}});
 it('unconfirmed or changed phone denies readiness',async()=>{await db.exec('UPDATE auth.users SET phone_confirmed_at=NULL');expect(await ready()).toBe(false);await db.exec("UPDATE auth.users SET phone_confirmed_at=now(),phone='919876543211'");expect(await ready()).toBe(false);await db.exec("UPDATE auth.users SET phone='919876543210'");});
 it('active, deleted or completed applicants cannot advertise draft readiness',async()=>{await db.exec('UPDATE workers SET is_active=true');expect(await ready()).toBe(false);await db.exec('UPDATE workers SET is_active=false,deleted_at=now()');expect(await ready()).toBe(false);await db.exec("UPDATE workers SET deleted_at=NULL;UPDATE onboarding_private.drafts SET state='completed'");expect(await ready()).toBe(false);await db.exec("UPDATE onboarding_private.drafts SET state='draft'");});
 it('Admin pilot OFF, privacy uncertified or exhausted creation cap denies readiness',async()=>{await db.exec('UPDATE onboarding_private.controls SET enabled=false');expect(await ready()).toBe(false);await db.exec('UPDATE onboarding_private.controls SET enabled=true,privacy_certified=false');expect(await ready()).toBe(false);await db.exec('UPDATE onboarding_private.controls SET privacy_certified=true');await db.exec(`INSERT INTO rpd_private.sessions VALUES('${actor}',now())`);expect(await ready()).toBe(false);await db.exec('DELETE FROM rpd_private.sessions');expect(await ready()).toBe(true);});
 it('anonymous and authenticated callers cannot name an actor directly',async()=>{for(const role of ['anon','authenticated']){await db.exec(`SET ROLE ${role}`);try{await expect(ready()).rejects.toThrow('permission denied');}finally{await db.exec('RESET ROLE');}}});
});
