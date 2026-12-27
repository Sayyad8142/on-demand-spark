// @vitest-environment node
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {beforeAll,afterAll,describe,it,expect} from 'vitest';
const dir=resolve('docs/mandatory-bank-signup-2026-12-27/admin-candidate');
const read=(f:string)=>readFileSync(resolve(dir,f),'utf8');
const ACTOR='11111111-1111-4111-8111-111111111111',WORKER='22222222-2222-4222-8222-222222222222';
const OTHER='33333333-3333-4333-8333-333333333333',SESSION='44444444-4444-4444-8444-444444444444';
const bank={holder:'Synthetic Worker',account:'001234567890',confirmation:'001234567890',ifsc:'TEST0000001',bankName:'Synthetic Bank'};
const json=(b:unknown)=>b===null?'NULL':`'${JSON.stringify(b).replace(/'/g,"''")}'::jsonb`;
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,phone text,phone_confirmed_at timestamptz);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE TABLE workers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id text,phone text,full_name text,deleted_at timestamptz,
 is_active boolean DEFAULT false,is_available boolean DEFAULT false,payout_ready boolean DEFAULT false,approval_status text,
 bank_account_number text,ifsc_code text,account_holder_name text,bank_name text,service_types text[],community text,communities text[]);
 CREATE SCHEMA rpd_private;CREATE TABLE rpd_private.sessions(id uuid PRIMARY KEY,actor_id uuid,worker_id uuid,state text,confirmed_at timestamptz);
 CREATE FUNCTION worker_provider_operation_allowed(text,text) RETURNS boolean LANGUAGE sql AS $$SELECT coalesce(current_setting('test.provider_on',true),'false')='true'$$;
 CREATE FUNCTION rpd_apply(uuid,uuid,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$BEGIN
 IF coalesce(current_setting('test.apply_failure',true),'false')='true' THEN RAISE EXCEPTION 'candidate_integrity_failed';END IF;
 UPDATE workers SET bank_account_number=$3->>'account_number',ifsc_code='TEST0000001',account_holder_name='Synthetic Worker',bank_name='Synthetic Bank' WHERE user_id=$1::text;
 RETURN jsonb_build_object('masked','XXXX7890');END$$;
 CREATE FUNCTION register_worker_v2(text,text,text,text,text,text,text,text[],text,text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('ok',true,'worker_id','${WORKER}')$$;
 GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
 GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated,service_role;
 INSERT INTO auth.users VALUES('${ACTOR}','919876543210',now()),('${OTHER}','919876543211',now());
 SELECT set_config('didi.approved_isolated_staging','mandatory-bank-v1',false);`);
 await db.exec(read('BASELINE-003.sql'));await db.exec(read('004-mandatory-bank.sql'));await db.exec(read('005-legacy-signup-guard.sql'));
 await db.query(`SELECT rpd_onboarding_prepare('${ACTOR}','Synthetic Worker')`);
 const row=(await db.query<{id:string}>(`SELECT id FROM workers WHERE user_id='${ACTOR}'`)).rows[0];
 await db.exec(`ALTER TABLE onboarding_private.drafts DISABLE TRIGGER ALL;UPDATE onboarding_private.drafts SET worker_id='${WORKER}' WHERE actor_id='${ACTOR}';ALTER TABLE workers DISABLE TRIGGER ALL;UPDATE workers SET id='${WORKER}' WHERE id='${row.id}';ALTER TABLE workers ENABLE TRIGGER ALL;ALTER TABLE onboarding_private.drafts ENABLE TRIGGER ALL;`);
});
afterAll(async()=>{await db?.close();});
const complete=(b:unknown=null,s:string|null=null,actor=ACTOR)=>db.query(`SELECT rpd_onboarding_complete('${actor}',ARRAY['maid'],'synthetic-community',${s?`'${s}'::uuid`:'NULL'},${json(b)})`);
const state=async()=> (await db.query<{state:string}>(`SELECT state FROM onboarding_private.drafts WHERE actor_id='${ACTOR}'`)).rows[0].state;
describe('inactive exact Admin mandatory bank candidate',()=>{
 it('rejects empty bankless completion and keeps draft inactive',async()=>{await expect(complete()).rejects.toThrow('bank_details_required');expect(await state()).toBe('draft');});
 it.each([
  [{...bank,holder:''},'account_holder_required'],[{...bank,account:'12345'},'invalid_account'],
  [{...bank,confirmation:'001234567891'},'account_mismatch'],[{...bank,ifsc:'BAD'},'invalid_ifsc'],
  [{...bank,bankName:''},'bank_name_required'],[{...bank,account:1234567890},'invalid_bank'],
 ])('rejects invalid required fields without completing',async(b,error)=>{await expect(complete(b)).rejects.toThrow(error);expect(await state()).toBe('draft');});
 it('refuses another applicant verification session',async()=>{await db.exec(`INSERT INTO rpd_private.sessions VALUES('${SESSION}','${OTHER}','${WORKER}','confirmed',now())`);await expect(complete({account_number:'001234567890'},SESSION)).rejects.toThrow();expect(await state()).toBe('draft');});
 it('does not accept pending verification as a valid bank',async()=>{await db.exec(`UPDATE rpd_private.sessions SET actor_id='${ACTOR}',state='pending' WHERE id='${SESSION}'`);await expect(complete({account_number:'001234567890'},SESSION)).rejects.toThrow('approval_required');expect(await state()).toBe('draft');});
 it('blocks completion while provider registration could run',async()=>{await db.exec("SELECT set_config('test.provider_on','true',false)");try{await expect(complete(bank)).rejects.toThrow('registration_controls_must_be_off');expect(await state()).toBe('draft');}finally{await db.exec("SELECT set_config('test.provider_on','false',false)");}});
 it('rolls back registration when confirmed candidate application fails',async()=>{await db.exec(`UPDATE rpd_private.sessions SET state='confirmed' WHERE id='${SESSION}';SELECT set_config('test.apply_failure','true',false)`);try{await expect(complete({account_number:'001234567890'},SESSION)).rejects.toThrow('candidate_integrity_failed');expect(await state()).toBe('draft');}finally{await db.exec("SELECT set_config('test.apply_failure','false',false)");}});
 it('anonymous callers cannot call draft completion or validator',async()=>{await db.exec('SET ROLE anon');try{await expect(complete(bank)).rejects.toThrow('permission denied');await expect(db.query(`SELECT rpd_validate_onboarding_bank(${json(bank)})`)).rejects.toThrow('permission denied');}finally{await db.exec('RESET ROLE');}});
 it('legacy signup cannot omit or mismatch bank values or call the unguarded base',async()=>{await db.exec(`SELECT set_config('test.uid','${ACTOR}',false);SET ROLE authenticated`);try{await expect(db.query("SELECT register_worker_v2('Synthetic','+919876543210',NULL,NULL,NULL,NULL,NULL,ARRAY['maid'],'synthetic',NULL)")).rejects.toThrow('invalid_bank');await expect(db.query("SELECT onboarding_private.register_worker_v2('Synthetic','+919876543210',NULL,NULL,NULL,NULL,NULL,ARRAY['maid'],'synthetic',NULL)")).rejects.toThrow('permission denied');}finally{await db.exec('RESET ROLE');}});
 it('valid reviewed manual details complete the same worker with leading zeros and no work activation',async()=>{await complete(bank);const row=(await db.query<{id:string;account:string;is_active:boolean;is_available:boolean;approval_status:string}>(`SELECT id,bank_account_number AS account,is_active,is_available,approval_status FROM workers WHERE user_id='${ACTOR}'`)).rows[0];expect(row).toEqual({id:WORKER,account:bank.account,is_active:false,is_available:false,approval_status:'pending_approval'});expect(await state()).toBe('completed');});
 it('repeat completion preserves the saved account and does not create workers',async()=>{await complete({...bank,account:'999999999999',confirmation:'999999999999'});expect((await db.query<{a:string}>('SELECT bank_account_number a FROM workers')).rows[0].a).toBe(bank.account);expect((await db.query<{n:number}>('SELECT count(*)::int n FROM workers')).rows[0].n).toBe(1);});
});
