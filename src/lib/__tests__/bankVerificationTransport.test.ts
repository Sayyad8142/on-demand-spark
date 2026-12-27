import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
const h=vi.hoisted(()=>({getSession:vi.fn(),invoke:vi.fn(),rpc:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:h.getSession},functions:{invoke:h.invoke},rpc:h.rpc}}));
import {makeAuthenticatedBankTransport,bankVerificationStagingEnabled} from '../bankVerification';
import {getSupabaseUrl,getSupabaseAnonKey} from '@/config/env';
import {REVIEW_ACCOUNT,REVIEW_SESSION,syntheticBankSession} from '../bankVerificationReview';
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','approved');vi.stubEnv('VITE_SUPABASE_URL','https://isolated-staging.example.test');h.getSession.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic-token'}}});});
afterEach(()=>vi.unstubAllEnvs());
describe('existing authenticated Admin client',()=>{
 it('all five actions use exact function payload and existing session token, no worker id',async()=>{
  h.invoke.mockResolvedValue({data:syntheticBankSession(),error:null});const t=makeAuthenticatedBankTransport(REVIEW_ACCOUNT);
  const actions:any[]=[{action:'current'},{action:'create',request_id:REVIEW_SESSION,consent_version:'rpd-consent-v1',consent:true},{action:'status',session_id:REVIEW_SESSION},{action:'confirm',session_id:REVIEW_SESSION,confirm:true},{action:'retry',previous_session_id:REVIEW_SESSION,request_id:REVIEW_ACCOUNT,consent_version:'rpd-consent-v1',consent:true}];
  for(const body of actions){await t.invoke(body);expect(h.invoke).toHaveBeenLastCalledWith('worker-bank-verification',{body,headers:{Authorization:'Bearer synthetic-token'}});expect(body).not.toHaveProperty('worker_id');}
 });
 it('readiness RPC has no worker id or other arguments',async()=>{h.rpc.mockResolvedValue({data:{ready:false},error:null});await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).readiness();expect(h.rpc).toHaveBeenCalledWith('get_my_payout_readiness');});
 it('account switch during response discards bank data',async()=>{h.getSession.mockResolvedValueOnce({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic-token'}}}).mockResolvedValueOnce({data:{session:{user:{id:'other'},access_token:'other'}}});h.invoke.mockResolvedValue({data:syntheticBankSession(),error:null});expect(await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});});
 it('signed-out/wrong account sends no request',async()=>{h.getSession.mockResolvedValue({data:{session:null}});expect(await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});expect(h.invoke).not.toHaveBeenCalled();});
 it('functions HTTP error preserves only documented JSON envelope',async()=>{h.invoke.mockResolvedValue({data:null,error:{context:new Response(JSON.stringify({error:{code:'feature_disabled'}}),{status:503})}});expect(await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'feature_disabled'}});});
 it('isolated staging cannot fall back to the production URL or publishable key',()=>{vi.stubEnv('VITE_SUPABASE_URL','');expect(()=>getSupabaseUrl()).toThrow();vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','');expect(()=>getSupabaseAnonKey()).toThrow();vi.stubEnv('VITE_SUPABASE_URL','https://isolated-staging.example.test');vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','synthetic-publishable');expect(getSupabaseUrl()).toBe('https://isolated-staging.example.test');expect(getSupabaseAnonKey()).toBe('synthetic-publishable');});
 it.each(['https://paywwbuqycovjopryele.supabase.co','', 'http://isolated.test'])('unsafe staging URL %s cannot reach financial endpoints',async url=>{vi.stubEnv('VITE_SUPABASE_URL',url);expect(bankVerificationStagingEnabled()).toBe(false);expect(await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'feature_disabled'}});expect(h.invoke).not.toHaveBeenCalled();});
});
