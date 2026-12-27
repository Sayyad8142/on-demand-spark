// @vitest-environment node
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {z} from 'zod-smart-payout';
import {beforeEach,describe,it,expect,vi} from 'vitest';
const ACTOR='11111111-1111-4111-8111-111111111111';
const bank={holder:'Synthetic Worker',account:'001234567890',confirmation:'001234567890',ifsc:'TEST0000001',bankName:'Synthetic Bank'};
const source=readFileSync('docs/mandatory-bank-signup-2026-12-27/admin-candidate/worker-bank-onboarding/index.ts','utf8')
 .replace(/^import .*;\n/gm,'').replace('export async function handler','async function handler').replace('if(import.meta.main)Deno.serve(handler);','');
const js=transpileModule(source,{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None}}).outputText;
let config:Record<string,string>,user:any,rpc:ReturnType<typeof vi.fn>,getUser:ReturnType<typeof vi.fn>;
const handler=()=>new Function('z','corsHeaders','env','server','rpc','bankFingerprint','decryptBank',`${js};return handler;`)(z,{},(key:string)=>config[key],()=>({auth:{getUser}}),rpc,vi.fn(),vi.fn()) as (req:Request)=>Promise<Response>;
const req=(body:unknown,authorized=true)=>new Request('https://isolated.invalid/functions/v1/worker-bank-onboarding',{method:'POST',headers:authorized?{Authorization:'Bearer synthetic-session'}:{},body:JSON.stringify(body)});
beforeEach(()=>{config={RPD_ONBOARDING:'isolated',SUPABASE_URL:'https://isolated.invalid'};user={id:ACTOR,phone:'919876543210',phone_confirmed_at:'2026-12-27T00:00:00Z'};getUser=vi.fn(async()=>({data:{user},error:null}));rpc=vi.fn(async(_db,name)=>name==='rpd_onboarding_state'?{onboarding_state:'draft',worker_id:ACTOR}:name==='rpd_onboarding_complete'?{ok:true,worker_id:ACTOR,onboarding_state:'completed'}:true);});
describe('inactive exact Admin mandatory-bank endpoint',()=>{
 it('rejects unsigned requests without any RPC',async()=>{expect((await handler()(req({action:'validate_bank',bank_details:bank},false))).status).toBe(401);expect(rpc).not.toHaveBeenCalled();});
 it('rejects an invalid authenticated session',async()=>{getUser.mockResolvedValue({error:new Error('invalid'),data:{user:null}});expect((await handler()(req({action:'current'}))).status).toBe(401);expect(rpc).not.toHaveBeenCalled();});
 it('requires a confirmed Indian phone',async()=>{user.phone_confirmed_at=null;expect((await handler()(req({action:'current'}))).status).toBe(409);expect(rpc).not.toHaveBeenCalled();});
 it.each(['','https://paywwbuqycovjopryele.supabase.co'])('refuses production or missing staging host %s',async url=>{config.SUPABASE_URL=url;expect((await handler()(req({action:'current'}))).status).toBe(503);expect(rpc).not.toHaveBeenCalled();});
 it('refuses supplied worker identity and unvalidated mismatched digits',async()=>{for(const body of [{action:'validate_bank',bank_details:bank,worker_id:'other'},{action:'validate_bank',bank_details:{...bank,confirmation:'001234567891'}}])expect((await handler()(req(body))).status).toBe(400);expect(rpc).not.toHaveBeenCalled();});
 it('acknowledges formatting without echoing any bank details',async()=>{const response=await handler()(req({action:'validate_bank',bank_details:bank}));expect(await response.json()).toEqual({ok:true,bank_details_valid:true,contract:'mandatory-bank-v1'});expect(response.headers.get('cache-control')).toBe('no-store');expect(rpc.mock.calls[0][2]).toEqual({p_actor:ACTOR});});
 it('does not validate an existing registered worker as an applicant',async()=>{rpc.mockResolvedValue({onboarding_state:'registered'});expect((await handler()(req({action:'validate_bank',bank_details:bank}))).status).toBe(409);expect(rpc).toHaveBeenCalledTimes(1);});
 it('requires exactly one approved candidate or reviewed bank payload',async()=>{for(const fields of [{},{session_id:ACTOR,bank_details:bank}])expect((await handler()(req({action:'complete',service_types:['maid'],community:'synthetic',...fields}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled();});
 it('passes manual bank only to atomic own-actor completion',async()=>{expect((await handler()(req({action:'complete',service_types:['maid'],community:'synthetic',session_id:null,bank_details:bank}))).status).toBe(200);expect(rpc).toHaveBeenCalledExactlyOnceWith(expect.anything(),'rpd_onboarding_complete',{p_actor:ACTOR,p_services:['maid'],p_community:'synthetic',p_session:null,p_bank:bank});});
 it('sanitizes thrown errors containing private account values',async()=>{rpc.mockRejectedValue(new Error('internal '+bank.account));const response=await handler()(req({action:'validate_bank',bank_details:bank}));expect(response.status).toBe(503);expect(await response.json()).toEqual({error:{code:'onboarding_unavailable'}});});
});
