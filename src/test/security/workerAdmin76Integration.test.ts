// @vitest-environment node
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {z} from 'zod-smart-payout';
import {beforeEach,describe,it,expect,vi} from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {ManualBankOnboarding,WorkerBankOnboarding,parseOnboardingReply,type OnboardingAction} from '@/lib/workerBankOnboarding';
const dir='docs/worker-admin-compatibility-2026-12-28/admin-candidate/';
function compile(file:string){return transpileModule(readFileSync(dir+file,'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'').replace('if(import.meta.main)Deno.serve(handler);',''),{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None}}).outputText;}
type Bank={account_number:string;ifsc:string;holder_name:string;bank_name:string;account_status:string};
type RecordBank={id:string;worker_id:string;ciphertext:string;fingerprint:string;source:'manual'|'passbook_scan';last4:string;ifsc:string;holder_name:string;bank_name:string};
const domain=new Function(compile('domain-76f90eb1.ts')+';return {manualBank,encryptBank,decryptBank,bankFingerprint};')() as {manualBank:(bank:unknown)=>Bank;encryptBank:(...args:unknown[])=>Promise<string>;decryptBank:(...args:unknown[])=>Promise<Bank>;bankFingerprint:(...args:unknown[])=>Promise<string>};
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
const handler=new Function('z','corsHeaders','env','server','rpc','manualBank','encryptBank','decryptBank','bankFingerprint',compile('onboarding-76f90eb1.ts')+';return handler;')(z,{},(key:string)=>config[key]??'',()=>({auth:{getUser:async()=>({data:{user:{id:ACTOR}},error:null})}}),rpc,domain.manualBank,domain.encryptBank,domain.decryptBank,domain.bankFingerprint) as (req:Request)=>Promise<Response>;
const api={invoke:async(body:OnboardingAction)=>{calls.push(body);return (await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify(body)}))).json();}};
beforeEach(()=>{config={SUPABASE_URL:'https://synthetic.invalid',RPD_ONBOARDING:'isolated',RPD_BANK_ENCRYPTION_KEY_V1:btoa('k'.repeat(32)),RPD_BANK_FINGERPRINT_KEY:'synthetic'};state='registered';record=null;confirmed=false;authorized=true;fail=null;calls=[];rpc.mockClear();});
describe('Worker 80eff259 adapter against exact Admin 76f90eb1',()=>{
 it.each(['manual','passbook_scan'] as const)('OTP draft → %s candidate → confirmation → atomic complete without UPI',async source=>{
  const flow=new WorkerBankOnboarding(api);expect((await flow.call({action:'prepare',full_name:bank.holder})).state).toBe('draft');
  const candidate=await new ManualBankOnboarding(api).submit(bank,source);expect(candidate).toMatchObject({confirmed:true,masked:'XXXX7890',source});
  expect(record.ciphertext).not.toContain(bank.account);expect(JSON.stringify(safe())).not.toContain(bank.account);
  const body:OnboardingAction={action:'complete',service_types:['maid'],community:'synthetic',session_id:null,manual_candidate_id:candidate!.id};
  expect((await flow.call(body)).state).toBe('completed');expect(calls.map(b=>b.action)).toEqual(['prepare','save_manual','confirm_manual','complete']);expect(calls.at(-1)).not.toHaveProperty('bank_details');
 });
 it('failed confirmation reuses the exact request and recovers before Step 3',async()=>{state='draft';const flow=new ManualBankOnboarding(api);fail='rpd_onboarding_confirm_manual';expect(await flow.submit(bank,'manual')).toBeNull();const first=calls[0];fail=null;expect(await flow.submit(bank,'manual')).toMatchObject({confirmed:true});expect(calls[2]).toEqual(first);expect(parseOnboardingReply(await api.invoke({action:'current'})).manualBank).toMatchObject({confirmed:true,masked:'XXXX7890'});});
 it('failed completion preserves candidate-only replay and sanitized error',async()=>{state='draft';const candidate=await new ManualBankOnboarding(api).submit(bank,'manual');const flow=new WorkerBankOnboarding(api),body:OnboardingAction={action:'complete',session_id:null,manual_candidate_id:candidate!.id,service_types:['maid'],community:'synthetic'};fail='rpd_onboarding_complete_manual';expect((await flow.call(body)).error).toBe('onboarding_unavailable');fail=null;expect((await flow.call(body)).state).toBe('completed');expect(calls.at(-1)).toEqual(calls.at(-2));});
 it('invalid/mismatched input makes no request',async()=>{expect(await new ManualBankOnboarding(api).submit({...bank,confirmation:'009999999999'},'manual')).toBeNull();expect(calls).toEqual([]);});
 it('pilot/backend OFF refuses manual setup, not just UPI',async()=>{authorized=false;expect(await new ManualBankOnboarding(api).submit(bank,'manual')).toBeNull();expect(record).toBeNull();});
 it('bankless or dual-method completion is refused before transport',async()=>{const flow=new WorkerBankOnboarding(api);for(const fields of [{session_id:null},{session_id:ACTOR,manual_candidate_id:WORKER}])expect((await flow.call({action:'complete',service_types:['maid'],community:'synthetic',...fields})).error).toBe('bank_details_required');expect(calls).toEqual([]);});
 it('unconfirmed backend candidate cannot complete even if a caller supplies an ID',async()=>{state='draft';fail='rpd_onboarding_confirm_manual';await new ManualBankOnboarding(api).submit(bank,'manual');const result=await api.invoke({action:'complete',session_id:null,manual_candidate_id:record.id,service_types:['maid'],community:'synthetic'});expect(result).toEqual({error:{code:'confirmation_required'}});expect(state).toBe('draft');});
 it('raw bank payload and client worker identity are rejected by strict Admin schema',async()=>{for(const fields of [{bank_details:bank},{worker_id:WORKER}]){const r=await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify({action:'complete',session_id:null,service_types:['maid'],community:'synthetic',...fields})}));expect(r.status).toBe(400);}});
 it('edits use a new candidate request, while duplicate taps share one save',async()=>{state='draft';const flow=new ManualBankOnboarding(api);const a=flow.submit(bank,'manual'),b=flow.submit(bank,'manual');expect(a).toBe(b);await a;const first=calls[0];await flow.submit({...bank,holder:'Corrected Worker'},'manual');expect(calls[2]).toMatchObject({action:'save_manual',holder_name:'Corrected Worker'});expect((calls[2] as Extract<OnboardingAction,{action:'save_manual'}>).request_id).not.toBe((first as Extract<OnboardingAction,{action:'save_manual'}>).request_id);});
});

describe('exact Admin confirmed UPI completion',()=>{
 it('confirmed UPI candidate completes atomically with only session_id',async()=>{
  const providerBank=domain.manualBank({account_number:bank.account,confirm_account_number:bank.confirmation,ifsc:bank.ifsc,holder_name:bank.holder,bank_name:bank.bankName});
  const ciphertext=await domain.encryptBank(providerBank,ACTOR,WORKER,config.RPD_BANK_ENCRYPTION_KEY_V1,'v1');const fingerprint=await domain.bankFingerprint(providerBank,config.RPD_BANK_FINGERPRINT_KEY);
  rpc.mockImplementationOnce(async()=>true).mockImplementationOnce(async()=>({state:'confirmed'})).mockImplementationOnce(async()=>({worker_id:WORKER,key_version:'v1',ciphertext,bank_fingerprint:fingerprint})).mockImplementationOnce(async(_db,_name,p)=>{expect(p).toMatchObject({p_actor:ACTOR,p_session:ACTOR,p_bank:providerBank});return {ok:true,worker_id:WORKER,onboarding_state:'completed'};});
  const flow=new WorkerBankOnboarding(api);expect((await flow.call({action:'complete',service_types:['maid'],community:'synthetic',session_id:ACTOR})).state).toBe('completed');expect(calls[0]).not.toHaveProperty('manual_candidate_id');expect(calls[0]).not.toHaveProperty('bank_details');
 });
 it('pending UPI status cannot complete and does not decrypt or apply a bank',async()=>{rpc.mockImplementationOnce(async()=>true).mockImplementationOnce(async()=>({state:'pending'}));const result=await new WorkerBankOnboarding(api).call({action:'complete',service_types:['maid'],community:'synthetic',session_id:ACTOR});expect(result.error).toBe('approval_required');expect(rpc.mock.calls.map(([,name])=>name)).toEqual(['rpd_onboarding_authorize','rpd_get']);});
});
