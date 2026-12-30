import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
const h=vi.hoisted(()=>({session:vi.fn(),invoke:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:h.session},functions:{invoke:h.invoke}}}));
import {WorkerBankOnboarding,makeOnboardingTransport,parseOnboardingReply,saveApplicant,readApplicant,completeVerifiedBank,ManualBankOnboarding,type OnboardingAction} from '../workerBankOnboarding';
import type {VerificationSession} from '../bankVerification';
import {REVIEW_ACCOUNT} from '../bankVerificationReview';
import {setStartupAccount,invalidateStartupAccount} from '../startupSession';
const draft={worker_id:REVIEW_ACCOUNT,onboarding_state:'draft',restricts_work:true};
beforeEach(()=>{setStartupAccount(REVIEW_ACCOUNT);vi.clearAllMocks();vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','approved');vi.stubEnv('VITE_SUPABASE_URL','https://isolated.example.test');h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic'}}});});
afterEach(()=>{vi.unstubAllEnvs();sessionStorage.clear();});
describe('Admin 76f90eb1 onboarding contract',()=>{
 it.each([{action:'prepare',full_name:'Synthetic Worker'},{action:'current'},{action:'complete',service_types:['maid'],community:'synthetic',session_id:null}] as const)('sends exact $action body without client identity',async body=>{h.invoke.mockResolvedValue({data:draft,error:null});await makeOnboardingTransport(REVIEW_ACCOUNT).invoke(body as OnboardingAction);expect(h.invoke).toHaveBeenCalledWith('worker-bank-onboarding',{body,headers:{Authorization:'Bearer synthetic'},signal:expect.any(AbortSignal)});expect(body).not.toHaveProperty('worker_id');expect(body).not.toHaveProperty('phone');});
 it('rejects wrong session before calling backend',async()=>{h.session.mockResolvedValue({data:{session:null}});expect(await makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});expect(h.invoke).not.toHaveBeenCalled();});
 it('discards an account-switch reply',async()=>{h.invoke.mockResolvedValue({data:draft,error:null});h.session.mockResolvedValueOnce({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic'}}}).mockResolvedValueOnce({data:{session:{user:{id:'other'}}}});expect(await makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});});
 it('same-account replacement token cannot accept an old bank response',async()=>{
  h.invoke.mockResolvedValue({data:draft,error:null});h.session.mockResolvedValueOnce({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic'}}}).mockResolvedValueOnce({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'replacement'}}});
  expect(await makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});
 });
 it('logout and same-account login discard a still-pending bank response',async()=>{
  h.invoke.mockImplementation(async()=>{invalidateStartupAccount();setStartupAccount(REVIEW_ACCOUNT);return {data:draft,error:null};});
  await expect(makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'current'})).rejects.toThrow();
 });
 it('provider OFF does not block same-session secure manual draft operations',async()=>{vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','');h.invoke.mockResolvedValue({data:draft,error:null});expect(await makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual(draft);expect(h.invoke).toHaveBeenCalledTimes(1);});
 it('retains documented HTTP error',async()=>{h.invoke.mockResolvedValue({error:{context:new Response(JSON.stringify({error:{code:'verified_mobile_required'}}),{status:409})}});expect(await makeOnboardingTransport(REVIEW_ACCOUNT).invoke({action:'prepare',full_name:'Synthetic Worker'})).toEqual({error:{code:'verified_mobile_required'}});});
 it('one complete call for repeated taps; unknown replay uses identical payload',async()=>{let resolve!:(v:unknown)=>void;const invoke=vi.fn((_body:unknown)=>new Promise(r=>{resolve=r;}));const flow=new WorkerBankOnboarding({invoke});const body:OnboardingAction={action:'complete',service_types:['maid'],community:'synthetic',session_id:null,manual_candidate_id:REVIEW_ACCOUNT};const a=flow.call(body as OnboardingAction),b=flow.call(body as OnboardingAction);expect(a).toBe(b);expect(invoke).toHaveBeenCalledTimes(1);resolve(null);expect((await a).error).toBe('onboarding_unavailable');const c=flow.call(body as OnboardingAction);resolve({ok:true,worker_id:REVIEW_ACCOUNT,onboarding_state:'completed',replayed:true});expect((await c).state).toBe('completed');expect(invoke.mock.calls.map(([b])=>b)).toEqual([body,body]);});
 it('parses current completed and refuses malformed/unconfirmed registration',()=>{expect(parseOnboardingReply({...draft,onboarding_state:'completed',restricts_work:false}).state).toBe('completed');expect(parseOnboardingReply({...draft,restricts_work:false}).error).toBeTruthy();expect(parseOnboardingReply({ok:true,worker_id:REVIEW_ACCOUNT}).state).toBeNull();});
 it('a pending current read never stands in for completion or a changed request',async()=>{
  let finish!:(value:unknown)=>void;const invoke=vi.fn(()=>new Promise(r=>{finish=r;}));const flow=new WorkerBankOnboarding({invoke});
  const current=flow.call({action:'current'});
  expect((await flow.call({action:'complete',service_types:['maid'],community:'synthetic',session_id:null,manual_candidate_id:REVIEW_ACCOUNT})).error).toBe('onboarding_in_progress');
  expect(invoke).toHaveBeenCalledTimes(1);finish(draft);expect((await current).state).toBe('draft');
 });
 it('resume metadata is account-bound and excludes extra bank/session verdicts',()=>{saveApplicant(REVIEW_ACCOUNT,{fullName:'Synthetic Worker',services:['maid'],community:'synthetic'});expect(readApplicant('other')).toBeNull();expect(readApplicant(REVIEW_ACCOUNT)).toEqual({fullName:'Synthetic Worker',services:['maid'],community:'synthetic'});});
 it('explicit simulated or non-ok completion cannot count as genuine registration',async()=>{expect(parseOnboardingReply({...draft,simulated:true}).error).toBeTruthy();const flow=new WorkerBankOnboarding({invoke:async()=>({onboarding_state:'completed',worker_id:REVIEW_ACCOUNT,restricts_work:false,ok:false})});expect((await flow.call({action:'complete',service_types:['maid'],community:'synthetic',session_id:null})).state).toBeNull();});
});
describe('mandatory signup bank contract guards',()=>{
 it('refuses bankless completion before transport',async()=>{const invoke=vi.fn();const flow=new WorkerBankOnboarding({invoke});expect((await flow.call({action:'complete',service_types:['maid'],community:'synthetic',session_id:null})).error).toBe('bank_details_required');expect(invoke).not.toHaveBeenCalled();});
 it('requires complete masked backend details, not just a confirmed state',()=>{const candidate={id:REVIEW_ACCOUNT,state:'confirmed',holder:'Synthetic',bank:'Synthetic Bank',masked:'XXXX7890',ifsc:'TEST0000001'};expect(completeVerifiedBank(candidate as unknown as VerificationSession)).toBe(true);for(const key of ['holder','bank','masked','ifsc'])expect(completeVerifiedBank({...candidate,[key]:null} as unknown as VerificationSession)).toBe(false);expect(completeVerifiedBank({...candidate,state:'pending'} as unknown as VerificationSession)).toBe(false);});
 it('validation cannot treat old, false or explicitly simulated answers as genuine',async()=>{const bank={holder:'Synthetic',account:'00123456789',confirmation:'00123456789',ifsc:'TEST0000001',bankName:'Synthetic Bank'};for(const raw of [{ok:true},{ok:true,bank_details_valid:true},{ok:true,bank_details_valid:true,contract:'mandatory-bank-v1',simulated:true}])expect(await new ManualBankOnboarding({invoke:async()=>raw}).submit(bank,'manual')).toBeNull();});
});
