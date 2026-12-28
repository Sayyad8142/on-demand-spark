// @vitest-environment node
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {z} from 'zod-smart-payout';
import {beforeEach,describe,it,expect,vi} from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {ManualBankOnboarding,WorkerBankOnboarding,parseOnboardingReply,type OnboardingAction} from '@/lib/workerBankOnboarding';
const dir='docs/phase1-manual-bank-release-2026-12-28/admin-candidate/';
function compile(file:string){return transpileModule(readFileSync(dir+file,'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'').replace('if(import.meta.main)Deno.serve(handler);',''),{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None}}).outputText;}
type Bank={account_number:string;ifsc:string;holder_name:string;bank_name:string;account_status:string};
type RecordBank={id:string;worker_id:string;ciphertext:string;fingerprint:string;source:'manual'|'passbook_scan';last4:string;ifsc:string;holder_name:string;bank_name:string};
const domain=new Function(compile('domain-45e48dac.ts')+';return {manualBank,encryptBank,decryptBank,bankFingerprint};')() as {manualBank:(bank:unknown)=>Bank;encryptBank:(...args:unknown[])=>Promise<string>;decryptBank:(...args:unknown[])=>Promise<Bank>;bankFingerprint:(...args:unknown[])=>Promise<string>};
const ACTOR='11111111-1111-4111-8111-111111111111',WORKER='22222222-2222-4222-8222-222222222222';
const bank={holder:'Synthetic Worker',account:'001234567890',confirmation:'001234567890',ifsc:'TEST0000001',bankName:'Synthetic Bank'};
let config:Record<string,string>,state:string,record:RecordBank|null,confirmed:boolean,authorized:boolean,fail:string|null,calls:OnboardingAction[];
const safe=()=>({candidate_id:record.id,method:record.source,account_number_masked:'XXXX'+record.last4,ifsc:record.ifsc,account_holder_name:record.holder_name,bank_name:record.bank_name,confirmed,bank_verified:false,applied:state==='completed'});
// Exact Admin handler/domain, real local encryption; database RPCs are isolated synthetic boundaries.
const rpc=vi.fn(async(_db:unknown,name:string,p:{p_actor?:string;p_request?:string;p_evidence?:RecordBank;p_candidate?:string;p_bank?:Bank}):Promise<unknown>=>{
 expect(p.p_actor ?? ACTOR).toBe(ACTOR);
 if(name==='rpd_onboarding_authorize')return authorized;
 if(name==='rpd_onboarding_prepare') {state='draft';return {onboarding_state:state,worker_id:WORKER,restricts_work:true};}
 if(name==='rpd_onboarding_state')return {onboarding_state:state,worker_id:WORKER,restricts_work:state==='draft',manual_bank:record?safe():null};
 if(name===fail)throw new Error('private database failure '+bank.account);
 if(name==='rpd_onboarding_save_manual') {if(record && record.id===p.p_request && record.fingerprint!==p.p_evidence.fingerprint)throw new Error('request_id_conflict');record={id:p.p_request,worker_id:WORKER,...p.p_evidence};return safe();}
 if(name==='rpd_onboarding_confirm_manual') {expect(p.p_candidate).toBe(record.id);confirmed=true;return safe();}
 if(name==='rpd_onboarding_manual_record') {expect(p.p_candidate).toBe(record.id);return {...record,confirmed_at:confirmed?'2026-12-28T00:00:00Z':null};}
 if(name==='rpd_onboarding_complete_manual') {expect(p.p_bank.account_number).toBe(bank.account);state='completed';return {ok:true,onboarding_state:state,worker_id:WORKER,bank_details_provided:true,bank_verified:false};}
 throw new Error('unexpected_rpc');
});
const handler=new Function('z','corsHeaders','env','server','rpc','manualBank','encryptBank','decryptBank','bankFingerprint',compile('onboarding-45e48dac.ts')+';return handler;')(z,{},(key:string)=>config[key]??'',()=>({auth:{getUser:async()=>({data:{user:{id:ACTOR}},error:null})}}),rpc,domain.manualBank,domain.encryptBank,domain.decryptBank,domain.bankFingerprint) as (req:Request)=>Promise<Response>;
const api={invoke:async(body:OnboardingAction)=>{calls.push(body);return (await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify(body)}))).json();}};
beforeEach(()=>{config={SUPABASE_URL:'https://paywwbuqycovjopryele.supabase.co',RPD_ONBOARDING:'controlled_pilot',RPD_ONBOARDING_ACTOR_ID:ACTOR,RPD_EXECUTION:'off',RPD_BANK_ENCRYPTION_KEY_V1:btoa('k'.repeat(32)),RPD_BANK_FINGERPRINT_KEY:'synthetic'};state='registered';record=null;confirmed=false;authorized=true;fail=null;calls=[];rpc.mockClear();});

describe('latest Admin 45e48dac Phase 1 payment-free compatibility',()=>{
 it.each(['manual','passbook_scan'] as const)('existing backend OTP draft → %s → confirmed candidate → atomic complete with RPD OFF and provider keys absent',async source=>{
  const flow=new WorkerBankOnboarding(api);expect((await flow.call({action:'prepare',full_name:bank.holder})).state).toBe('draft');
  const candidate=await new ManualBankOnboarding(api).submit(bank,source);expect(candidate?.confirmed).toBe(true);
  const result=await flow.call({action:'complete',session_id:null,manual_candidate_id:candidate!.id,service_types:['maid'],community:'synthetic'});expect(result.state).toBe('completed');
  expect(config.RAZORPAYX_KEY_ID).toBeUndefined();expect(config.RPD_EXECUTION).toBe('off');expect(calls.map(b=>b.action)).toEqual(['prepare','save_manual','confirm_manual','complete']);expect(rpc.mock.calls.some(([,name])=>name.startsWith('rpd_claim')||name==='rpd_reserve')).toBe(false);
 });
 it('latest Admin refuses unapproved actor and missing-bank completion with no financial RPC',async()=>{config.RPD_ONBOARDING_ACTOR_ID=WORKER;expect((await new WorkerBankOnboarding(api).call({action:'prepare',full_name:bank.holder})).error).toBe('onboarding_disabled');expect(rpc).not.toHaveBeenCalled();config.RPD_ONBOARDING_ACTOR_ID=ACTOR;expect(await api.invoke({action:'complete',session_id:null,service_types:['maid'],community:'synthetic'})).toEqual({error:{code:'bank_details_required'}});expect(rpc.mock.calls.some(([,name])=>name.includes('complete'))).toBe(false);});
});
