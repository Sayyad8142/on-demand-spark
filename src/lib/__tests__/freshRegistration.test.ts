import {setStartupAccount} from '../startupSession';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {registerFreshWorker,parseRegistrationResponse,REGISTRATION_ERROR_TEXT} from '../bankOnboarding';
import {parseOnboardingReply} from '../workerBankOnboarding';
const account='11111111-1111-4111-8111-111111111111', worker='22222222-2222-4222-8222-222222222222';
const input={accountId:account,fullName:'Fresh Worker',phone:'9876543210',community:'test',services:['maid'],bank:{holder:'Fresh Worker',account:'001234567890',confirmation:'001234567890',ifsc:'TEST0000001',bankName:'Test Bank'}};
const identity=async()=>({id:account,phone:'919876543210'});
const state=(status:'current'|'fresh_registration_required'|'reauthentication_required'|'unavailable',restricted=false)=>async()=>({kind:'confirmed' as const,state:{contract_version:1 as const,status,worker_id:status==='current'?worker:null,bank_requirement:'required' as const,...(restricted?{registration_restricted:true as const}:{})}});
beforeEach(()=>setStartupAccount(account));
const success={ok:true,worker_id:worker,approval_status:'pending_approval',bank_details_provided:true,payout_readiness:{ready:false}};
describe('fresh mandatory registration through the installed RPC',()=>{
 it('requires complete current bank data before any server operation',async()=>{const call=vi.fn();expect(await registerFreshWorker({...input,bank:null},call,identity,state('fresh_registration_required'))).toEqual({ok:false,error:'bank_details_missing'});expect(call).not.toHaveBeenCalled();});
 it('new-number registration uses the server new UUID, pending approval and exact bank fields without payments',async()=>{const call=vi.fn(async()=>({data:success,error:null}));expect(await registerFreshWorker(input,call,identity,state('fresh_registration_required'))).toMatchObject({ok:true,workerId:worker,approvalStatus:'pending_approval'});expect(call).toHaveBeenCalledExactlyOnceWith('register_worker_v2',expect.objectContaining({p_account_number:'001234567890',p_confirm_account_number:'001234567890',p_upi_id:null}));});
 it.each(['current','reauthentication_required','unavailable'] as const)('never registers on %s identity',async status=>{const call=vi.fn();expect((await registerFreshWorker(input,call,identity,state(status))).ok).toBe(false);expect(call).not.toHaveBeenCalled();});
 it('a reused-number hold is final and never causes another registration',async()=>{const call=vi.fn();expect(await registerFreshWorker(input,call,identity,state('reauthentication_required',true))).toEqual({ok:false,error:'worker_reregistration_restricted'});expect(call).not.toHaveBeenCalled();expect(parseRegistrationResponse({error:'worker_reregistration_restricted'})).toEqual({ok:false,error:'worker_reregistration_restricted'});expect(REGISTRATION_ERROR_TEXT.worker_reregistration_restricted).toContain('restricted');expect(parseOnboardingReply({error:'worker_reregistration_restricted'}).error).toBe('worker_reregistration_restricted');});
 it('account change after registration cannot claim completion for the new login',async()=>{const read=vi.fn().mockResolvedValueOnce(await identity()).mockResolvedValueOnce(await identity()).mockResolvedValue({id:'other',phone:'919876543210'});const call=vi.fn(async()=>({data:success,error:null}));expect(await registerFreshWorker(input,call,read,state('fresh_registration_required'))).toEqual({ok:false,error:'not_signed_in'});});
});

it('restriction messages are present in all bundled languages',async()=>{for(const lang of ['en','hi','te']){const locale=await import(`../../i18n/locales/${lang}.json`);expect(locale.default.worker.Registration_with_this_number_is_temporarily_restricted_Please_contact_your_Didi_Now_manager).toBeTruthy();}});
