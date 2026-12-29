import {beforeEach,describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({getSession:vi.fn(),invoke:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:mocks.getSession},functions:{invoke:mocks.invoke}}}));
import {makeBulkpeWorkerApi,BULKPE_CONSENT_VERSION,BULKPE_CONFIRMATION} from '../bulkpeWorker';
const session={user:{id:'synthetic-account'},access_token:'synthetic-test-token'};
beforeEach(()=>{vi.clearAllMocks();mocks.getSession.mockResolvedValue({data:{session}});mocks.invoke.mockResolvedValue({data:{state:'not_started'},error:null});});
describe('BulkPe own-session transport',()=>{
 it('pins the original session JWT, with no worker ID or provider key in the body',async()=>{await makeBulkpeWorkerApi('synthetic-account')({action:'current'});expect(mocks.invoke).toHaveBeenCalledWith('worker-bank-verification',{body:{action:'current'},signal:expect.any(AbortSignal),headers:{Authorization:`Bearer ${session.access_token}`}});});
 it('signed-out account cannot make a request',async()=>{mocks.getSession.mockResolvedValue({data:{session:null}});await expect(makeBulkpeWorkerApi('synthetic-account')({action:'current'})).rejects.toThrow('not_signed_in');expect(mocks.invoke).not.toHaveBeenCalled();});
 it('different account cannot make a request',async()=>{await expect(makeBulkpeWorkerApi('another-account')({action:'current'})).rejects.toThrow('not_signed_in');expect(mocks.invoke).not.toHaveBeenCalled();});
 it('account switching discards late response',async()=>{mocks.getSession.mockResolvedValueOnce({data:{session}}).mockResolvedValueOnce({data:{session:{...session,user:{id:'another-account'}}}});await expect(makeBulkpeWorkerApi('synthetic-account')({action:'current'})).rejects.toThrow('account_changed');});
 it('production OFF blocks create and confirmation before any service request',async()=>{const api=makeBulkpeWorkerApi('synthetic-account');await expect(api({action:'create',consent:true,consent_version:BULKPE_CONSENT_VERSION,confirmation:BULKPE_CONFIRMATION})).rejects.toThrow('disabled');await expect(api({action:'confirm',request_id:'11111111-1111-4111-8111-111111111111',confirm_bank:true})).rejects.toThrow('disabled');expect(mocks.invoke).not.toHaveBeenCalled();expect(mocks.getSession).not.toHaveBeenCalled();});
 it('provider errors are sanitized',async()=>{mocks.invoke.mockResolvedValue({data:null,error:{message:'sensitive-provider-error'}});await expect(makeBulkpeWorkerApi('synthetic-account')({action:'current'})).rejects.toThrow('unavailable');});
});