import {describe,it,expect,vi} from 'vitest';
import {registrationDestination} from '../useRegistrationDestination';
import {recoverRegistrationApplicant} from '@/lib/workerBankOnboarding';
const actor='11111111-1111-4111-8111-111111111111';
describe('server-backed registration startup',()=>{
 it('process restart with no local metadata resumes a server draft',async()=>{sessionStorage.clear();expect(await registrationDestination(actor,async()=>({onboarding_state:'draft',worker_id:actor,restricts_work:true}),async()=> 'not_registered',async()=>true)).toBe('/bank-onboarding');});
 it('completed registration never repeats account creation',async()=>{expect(await registrationDestination(actor,async()=>({onboarding_state:'completed',worker_id:actor,restricts_work:false}),async()=> 'eligible',async()=>true)).toBe('/home');});
 it('missing onboarding endpoint does not block existing login',async()=>{expect(await registrationDestination(actor,async()=>{throw Error('404');},async()=> 'eligible',async()=>true)).toBe('/home');});
 it('verified unregistered session offers safe details recovery even without a draft',async()=>{expect(await registrationDestination(actor,async()=>({onboarding_state:'registered'}),async()=> 'not_registered',async()=>true)).toBe('/bank-onboarding');});
 it('stalled onboarding read times out and existing worker reaches Home',async()=>{vi.useFakeTimers();try{const result=registrationDestination(actor,()=>new Promise(()=>{}),async()=> 'eligible',async()=>true);await vi.advanceTimersByTimeAsync(6001);expect(await result).toBe('/home');}finally{vi.useRealTimers();}});
 it('unknown network status never guesses an existing worker or signs out',async()=>{await expect(registrationDestination(actor,vi.fn(),async()=>{throw Error('offline');},async()=>true)).rejects.toThrow();});
 it('account change discards late routing',async()=>{const same=vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);await expect(registrationDestination(actor,async()=>({onboarding_state:'registered'}),async()=> 'eligible',same)).rejects.toThrow('account_changed');});
});
describe('explicit same-session optional recovery',()=>{
 const details={fullName:'Synthetic Worker',services:['maid'],community:'synthetic'};
 const checks={same:async()=>true,policy:async()=>({bankRequired:false}),eligibility:async()=> 'not_registered' as const};
 it('permits ordinary optional registration details only after server policy and identity confirmation',async()=>{sessionStorage.clear();expect(await recoverRegistrationApplicant(actor,details,{invoke:async()=>({error:{code:'onboarding_disabled'}})},checks)).toBe(true);expect(sessionStorage.getItem(`bank-applicant:${actor}`)).toContain('Synthetic Worker');});
 it('does not bypass server mandatory-bank policy or existing-worker protection',async()=>{for(const change of [{policy:async()=>({bankRequired:true})},{eligibility:async()=> 'eligible' as const}])expect(await recoverRegistrationApplicant(actor,details,{invoke:async()=>({error:{code:'onboarding_disabled'}})},{...checks,...change})).toBe(false);});
 it('never turns duplicate-phone refusal into normal registration',async()=>{expect(await recoverRegistrationApplicant(actor,details,{invoke:async()=>({error:{code:'phone_already_registered'}})},checks)).toBe(false);});
 it('account switch rejects late recovery metadata',async()=>{sessionStorage.clear();const same=vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);expect(await recoverRegistrationApplicant(actor,details,{invoke:async()=>({onboarding_state:'draft',worker_id:actor,restricts_work:true})},{...checks,same})).toBe(false);expect(sessionStorage.getItem(`bank-applicant:${actor}`)).toBeNull();});
});