import {beforeEach,describe,it,expect,vi} from 'vitest';
const h=vi.hoisted(()=>({policy:vi.fn(),same:vi.fn()}));
vi.mock('@/lib/upiOnboarding',()=>({readRegistrationBankPolicy:h.policy,samePayoutSession:h.same}));
import {completeBankFreeDraft} from '../workerBankOnboarding';
const actor='11111111-1111-4111-8111-111111111111';const applicant={fullName:'Worker',services:['maid'],community:'synthetic'};
beforeEach(()=>{vi.clearAllMocks();h.policy.mockResolvedValue({bankRequired:false});h.same.mockResolvedValue(true);});
describe('bank-free completion of an existing own draft',()=>{
 it('uses atomic complete, not an insertion or provider request',async()=>{const invoke=vi.fn(async()=>({ok:true,worker_id:actor,onboarding_state:'completed'}));expect((await completeBankFreeDraft(actor,applicant,{invoke})).state).toBe('completed');expect(invoke).toHaveBeenCalledWith({action:'complete',service_types:['maid'],community:'synthetic',session_id:null});});
 it('server bank-required refusal remains authoritative',async()=>{const invoke=vi.fn(async()=>({error:{code:'bank_details_required'}}));expect((await completeBankFreeDraft(actor,applicant,{invoke})).error).toBe('bank_details_required');});
 it('unknown policy cannot authorize bank-free draft completion',async()=>{h.policy.mockResolvedValue(null);const invoke=vi.fn();expect((await completeBankFreeDraft(actor,applicant,{invoke})).state).toBeNull();expect(invoke).not.toHaveBeenCalled();});
 it('synthetic completion remains forbidden',async()=>{const invoke=vi.fn(async()=>({ok:true,worker_id:actor,onboarding_state:'completed',sandbox:true}));expect((await completeBankFreeDraft(actor,applicant,{invoke})).state).toBeNull();});
});