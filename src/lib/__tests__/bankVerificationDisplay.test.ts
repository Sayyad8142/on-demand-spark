import {describe,it,expect} from 'vitest';
import {bankVerificationDisplay} from '../bankVerificationDisplay';
import {parseBulkpeView,BulkpeWorkerFlow} from '../bulkpeWorker';
import {BULKPE_CONTRACT,BULKPE_CONSENT,BULKPE_CONSENT_VERSION} from '../bulkpeWorker';
const initial={contract_version:BULKPE_CONTRACT,state:'not_started',enabled:true,can_create:true,payment_amount:1,manual_fallback_available:true,automatic_payment:false,automatic_refund:false,consent_version:BULKPE_CONSENT_VERSION,consent_text:BULKPE_CONSENT};
const candidate={...initial,state:'verified_candidate',can_create:false,request_id:'11111111-1111-4111-8111-111111111111',authorization_ends_at:'2099-01-01T00:00:00Z',window_kind:'internal_15_minutes',provider_link_expiry:'unknown',masked_account:'********0123',masked_name:'A***',masked_ifsc:'HDFC*******',confirmation_required:true,credit_amount:1,payment_status:'success',verified_at:'2026-12-30T00:00:00Z'};
import type {BankDetails} from '../bankSelfService';
const bank:BankDetails={status:'verified',setup:'registered',ownershipVerified:true,canEdit:false,failureReason:null,accountHolderName:'Asha',accountNumberMasked:'XXXX1234',ifsc:'HDFC0001234',bankName:'HDFC'};
describe('authoritative bank ownership display',()=>{
 it('zero payment never verifies retrieved details or permits confirmation/registration',async()=>{
  const v=parseBulkpeView({...candidate,state:'confirmed',confirmation_required:false,confirmed_at:'2026-12-30T00:00:00Z',credit_amount:0,payment_status:'not_confirmed',verified_at:null});
  expect(v?.state).toBe('verification_failed');expect(bankVerificationDisplay(bank,v).state).toBe('failed');
  const flow=new BulkpeWorkerFlow(async()=>v,true);await flow.current();await expect(flow.confirm(true)).rejects.toThrow('not_ready');await expect(flow.register({full_name:'Asha',phone:'+919876543210',community:'c1',service_types:['maid']})).rejects.toThrow('not_ready');
 });
 it('unknown independent evidence is never a green success',()=>{expect(parseBulkpeView({...candidate,payment_status:undefined})?.state).toBe('verification_failed');expect(bankVerificationDisplay({...bank,ownershipVerified:false},parseBulkpeView(initial)).state).toBe('pending');});
 it('confirmed payment is separate from the saved banks ownership result',()=>{expect(bankVerificationDisplay({...bank,ownershipVerified:false},parseBulkpeView(candidate)).state).toBe('pending');expect(bankVerificationDisplay(bank,parseBulkpeView(candidate)).state).toBe('verified');});
 it('payout eligibility alone never makes a bank verified',()=>{expect(bankVerificationDisplay({...bank,ownershipVerified:false,payoutEligible:true},null).state).toBe('pending');});
 it('provider failure overrides a contradictory old green bank response',()=>{expect(bankVerificationDisplay(bank,parseBulkpeView({...candidate,state:'verification_failed',confirmation_required:false})).state).toBe('failed');});
});
