import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
const h=vi.hoisted(()=>({session:vi.fn(),invoke:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:h.session},functions:{invoke:h.invoke}}}));
import {bankOnboardingEnabled,manualBankReleaseEnabled,makeAuthenticatedBankTransport} from '../bankVerification';
import {makeOnboardingTransport} from '../workerBankOnboarding';
const actor='11111111-1111-4111-8111-111111111111';
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('VITE_MANUAL_BANK_ONBOARDING','approved');vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','');vi.stubEnv('VITE_SUPABASE_URL','https://paywwbuqycovjopryele.supabase.co');h.session.mockResolvedValue({data:{session:{user:{id:actor},access_token:'synthetic'}}});h.invoke.mockResolvedValue({data:{onboarding_state:'draft',worker_id:actor,restricts_work:true},error:null});});
afterEach(()=>vi.unstubAllEnvs());
describe('Phase 1 existing-backend manual release',()=>{
 it('manual opt-in permits authenticated onboarding without any RPD staging flag or keys',async()=>{expect(bankOnboardingEnabled()).toBe(true);await makeOnboardingTransport(actor).invoke({action:'current'});expect(h.invoke).toHaveBeenCalledWith('worker-bank-onboarding',{body:{action:'current'},headers:{Authorization:'Bearer synthetic'},signal:expect.any(AbortSignal)});});
 it('Phase 1 blocks RPD transport, even with a conflicting verification staging flag',async()=>{vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','approved');expect(await makeAuthenticatedBankTransport(actor).invoke({action:'create',request_id:actor,consent:true,consent_version:'rpd-consent-v1'})).toEqual({error:{code:'feature_disabled'}});expect(h.invoke).not.toHaveBeenCalled();});
 it.each(['https://other.supabase.co','http://paywwbuqycovjopryele.supabase.co','https://paywwbuqycovjopryele.supabase.co.evil.test','https://user:pass@paywwbuqycovjopryele.supabase.co',''])('manual release never repoints to unapproved target %s',url=>{vi.stubEnv('VITE_SUPABASE_URL',url);expect(manualBankReleaseEnabled()).toBe(false);});
 it('manual OFF leaves normal authenticated onboarding independent of RPD',async()=>{vi.stubEnv('VITE_MANUAL_BANK_ONBOARDING','');expect(bankOnboardingEnabled()).toBe(false);await makeOnboardingTransport(actor).invoke({action:'current'});expect(h.invoke).toHaveBeenCalledWith('worker-bank-onboarding',{body:{action:'current'},headers:{Authorization:'Bearer synthetic'},signal:expect.any(AbortSignal)});});
 it('manual release never bypasses a missing session',async()=>{h.session.mockResolvedValue({data:{session:null}});expect(await makeOnboardingTransport(actor).invoke({action:'current'})).toEqual({error:{code:'unauthorized'}});expect(h.invoke).not.toHaveBeenCalled();});
});
