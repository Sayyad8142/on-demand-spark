import {BULKPE_CONSENT,BULKPE_CONSENT_VERSION,BULKPE_CONTRACT,type BulkpeApi} from './bulkpeWorker';
/** Only the network-disabled BankVerificationReview entrypoint imports this adapter. */
export function makeBulkpeWorkerReview(state='not_started'):BulkpeApi{
 const initial={contract_version:BULKPE_CONTRACT,state:'not_started',enabled:state!=='disabled',can_create:state!=='disabled',payment_amount:1,manual_fallback_available:true,automatic_payment:false,automatic_refund:false,consent_version:BULKPE_CONSENT_VERSION,consent_text:BULKPE_CONSENT};
 const candidate={...initial,state:'verified_candidate',can_create:false,request_id:'11111111-1111-4111-8111-111111111111',authorization_ends_at:'2099-01-01T00:00:00Z',window_kind:'internal_15_minutes',provider_link_expiry:'unknown',masked_account:'********0123',masked_name:'A***',masked_ifsc:'HDFC*******',confirmation_required:true,charge:null,gst:null,credit_amount:0};
 let current:Record<string,unknown>=state==='verified_candidate'?candidate:state==='creation_unknown'?{...candidate,state:'creation_unknown',confirmation_required:false,masked_account:null,masked_name:null,masked_ifsc:null}:initial;
 return async body=>{if(body.action==='create')current=candidate;if(body.action==='confirm')current={...candidate,state:'confirmed',confirmation_required:false,confirmed_at:'2026-12-29T00:00:00Z'};return current;};
}