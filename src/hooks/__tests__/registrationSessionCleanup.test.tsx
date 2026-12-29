import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {render,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const h=vi.hoisted(()=>({signOut:vi.fn(),read:vi.fn(),eligibility:vi.fn()}));
const actor='11111111-1111-4111-8111-111111111111';
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'11111111-1111-4111-8111-111111111111'},signOut:h.signOut})}));
vi.mock('@/lib/ownWorker',()=>({ownWorkerId:async()=>null,peekOwnWorkerId:()=>null,readOwnWorkerStatus:async()=>({data:null})}));
vi.mock('@/lib/loginEligibility',()=>({revalidateSignInEligibility:h.eligibility}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{
 from:()=>({select:()=>({or:()=>({maybeSingle:h.read})})}),
 auth:{getSession:async()=>({data:{session:{user:{id:'11111111-1111-4111-8111-111111111111'}}}})}
}}));
import {useDeletedWorkerSession} from '../useDeletedWorkerSession';
import {saveApplicant} from '@/lib/workerBankOnboarding';
function Hook(){useDeletedWorkerSession();return null;}
function show(path:string){render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={new QueryClient()}><Hook/></QueryClientProvider></MemoryRouter>);}
beforeEach(()=>{vi.clearAllMocks();sessionStorage.clear();h.read.mockResolvedValue({data:null,error:null});h.signOut.mockResolvedValue(undefined);h.eligibility.mockResolvedValue('not_registered');});
afterEach(cleanup);
describe('registration-only missing-worker cleanup',()=>{
 it('server-confirmed new applicant can finish onboarding without a worker row',async()=>{saveApplicant(actor,{fullName:'Worker',services:['maid'],community:'synthetic'});show('/bank-onboarding');await waitFor(()=>expect(h.eligibility).toHaveBeenCalled());expect(h.signOut).not.toHaveBeenCalled();});
 it('lost local metadata does not sign out a server-confirmed new applicant',async()=>{show('/bank-onboarding');await waitFor(()=>expect(h.eligibility).toHaveBeenCalled());expect(h.signOut).not.toHaveBeenCalled();});
 it('same metadata cannot suppress deleted-worker logout on Home',async()=>{saveApplicant(actor,{fullName:'Worker',services:['maid'],community:'synthetic'});show('/home');await waitFor(()=>expect(h.signOut).toHaveBeenCalledTimes(1));expect(h.eligibility).not.toHaveBeenCalled();});
 it('missing applicant or server-confirmed existing account still logs out after two successful absent reads',async()=>{h.eligibility.mockResolvedValue('eligible');saveApplicant(actor,{fullName:'Worker',services:['maid'],community:'synthetic'});show('/bank-onboarding');await waitFor(()=>expect(h.signOut).toHaveBeenCalledTimes(1));});
});