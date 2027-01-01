import {supabase} from '@/integrations/supabase/client';
import {z} from 'zod';

export const BULKPE_CONTRACT='worker-bulkpe-rpd-v1';
export const BULKPE_CONSENT_VERSION='bulkpe-worker-consent-v1';
export const BULKPE_CONFIRMATION='I AGREE TO PAY ₹1 FOR BANK VERIFICATION';
export const BULKPE_CONSENT='Bank verification requires you to manually pay ₹1 using your own bank account through UPI. We will retrieve your bank-registered name, account number and IFSC. No payment is made automatically. Provider charges or provider-required reversals may apply. Review the masked bank details and confirm before saving. You can use manual bank entry instead.';
/** Client release gate (owner-approved 30 Dec 2026). The server's enabled/can_create answers stay authoritative for every request. */
export const BULKPE_PRODUCTION_ENABLED=true;
const states=['not_started','creation_unknown','awaiting_payment','expired_requires_review','verified_candidate','confirmed','verification_failed'] as const;
const money=z.number().finite().nonnegative().nullable().optional();
const schema=z.object({
 contract_version:z.literal(BULKPE_CONTRACT),state:z.enum(states),enabled:z.boolean(),can_create:z.boolean(),
 payment_amount:z.literal(1),manual_fallback_available:z.literal(true),automatic_payment:z.literal(false),automatic_refund:z.literal(false),
 consent_version:z.literal(BULKPE_CONSENT_VERSION),consent_text:z.literal(BULKPE_CONSENT),
 request_id:z.string().uuid().optional(),authorization_ends_at:z.string().datetime({offset:true}).optional(),
 window_kind:z.literal('internal_15_minutes').optional(),provider_link_expiry:z.literal('unknown').optional(),
 payment_link:z.string().nullable().optional(),
 masked_account:z.string().regex(/^\*{8}\d{4}$/).nullable().optional(),masked_name:z.string().regex(/^.\*{3}$/u).nullable().optional(),masked_ifsc:z.string().regex(/^[A-Z]{4}\*{7}$/).nullable().optional(),
 confirmation_required:z.boolean().optional(),confirmed_at:z.string().datetime({offset:true}).nullable().optional(),
 charge:money,gst:money,credit_amount:money,
 payment_status:z.enum(['success','not_confirmed','unknown']).optional(),
 verified_at:z.string().datetime({offset:true}).nullable().optional(),
 registered_worker_id:z.string().uuid().nullable().optional(),
});
export type BulkpeView=z.infer<typeof schema>;
export function validBulkpeLink(link:string):boolean{
 try{const u=new URL(link);return link.length<4096&&![...link].some(c=>c.charCodeAt(0)<32)&&!/[\s]/.test(link)&&u.protocol==='upi:'&&u.hostname==='pay'&&!u.username&&!u.password&&!u.port&&!u.hash&&(u.pathname===''||u.pathname==='/')&&u.searchParams.getAll('pa').length===1&&/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(u.searchParams.get('pa')??'')&&u.searchParams.getAll('am').length===1&&/^1(?:\.0{1,2})?$/.test(u.searchParams.get('am')??'')&&u.searchParams.getAll('cu').length===1&&u.searchParams.get('cu')==='INR';}catch{return false;}
}
/** Project only known safe fields; reject unexpected full bank evidence before displaying anything. */
export function parseBulkpeView(raw:unknown):BulkpeView|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const o=raw as Record<string,unknown>;
 if(o.simulated===true||o.sandbox===true||['account_number','bank_account_number','account_holder_name','ifsc','ciphertext','provider_response','envelope'].some(k=>k in o))return null;
 const p=schema.safeParse(raw);if(!p.success)return null;const v=p.data;
 if(v.state!=='not_started'&&(!v.request_id||!v.authorization_ends_at||v.window_kind!=='internal_15_minutes'||v.provider_link_expiry!=='unknown'||v.can_create))return null;
 if(v.payment_link&&(!validBulkpeLink(v.payment_link)||v.state!=='awaiting_payment'))return null;
 if(['verified_candidate','confirmed'].includes(v.state)&&(!v.masked_account||!v.masked_name||!v.masked_ifsc))return null;
 if(v.state==='verified_candidate'&&v.confirmation_required!==true)return null;
 if(v.state==='confirmed'&&(!v.confirmed_at||v.confirmation_required!==false))return null;
 // Account retrieval (including provider SUCCESS with zero credit) is not ownership proof.
 if(['verified_candidate','confirmed'].includes(v.state)&&(v.credit_amount!==1||v.payment_status!=='success'||!v.verified_at))return {...v,state:'verification_failed',confirmation_required:false,payment_link:null};
 return v;
}
export function bulkpePaymentLink(v:BulkpeView|null,now=Date.now()):string|null{
 return v?.enabled&&v.state==='awaiting_payment'&&v.authorization_ends_at&&Date.parse(v.authorization_ends_at)>now&&v.payment_link&&validBulkpeLink(v.payment_link)?v.payment_link:null;
}
/** One server request-ID hint per account survives process closure. Never bank/link/token data or financial eligibility. */
export function bulkpeWasOpened(accountId:string,requestId:string):boolean{
 try{return sessionStorage.getItem(`bulkpe-opened:${accountId}`)===requestId||localStorage.getItem(`bulkpe-opened:${accountId}`)===requestId;}catch{return true;}
}
export function claimBulkpeLaunch(accountId:string,requestId:string):boolean{
 if(!accountId||!requestId||bulkpeWasOpened(accountId,requestId))return false;
 try{localStorage.setItem(`bulkpe-opened:${accountId}`,requestId);sessionStorage.setItem(`bulkpe-opened:${accountId}`,requestId);return true;}catch{return false;}
}
/** Release only the same request's marker after a proven NOT-opened result, never after uncertainty. */
export function releaseBulkpeLaunch(accountId:string,requestId:string,outcome:'opened'|'not_opened'|'unknown') {
 if(outcome!=='not_opened')return;
 try{if(sessionStorage.getItem(`bulkpe-opened:${accountId}`)===requestId)sessionStorage.removeItem(`bulkpe-opened:${accountId}`);if(localStorage.getItem(`bulkpe-opened:${accountId}`)===requestId)localStorage.removeItem(`bulkpe-opened:${accountId}`);}catch{/* Remain locked if storage fails. */}
}
export type BulkpeRegistration={full_name:string;phone:string;service_types:string[];community:string};
export type BulkpeAction={action:'current'}|{action:'register';request_id:string}&BulkpeRegistration|{action:'create';consent:true;consent_version:typeof BULKPE_CONSENT_VERSION;confirmation:typeof BULKPE_CONFIRMATION}|{action:'confirm';request_id:string;confirm_bank:true};
export type BulkpeApi=(body:BulkpeAction)=>Promise<unknown>;
/** Exact refusal codes of the deployed service; anything else stays a generic unavailable answer. */
export const BULKPE_ERRORS=['worker_sign_in_required','worker_verification_disabled','verification_configuration_unavailable','provider_funding_or_credentials_unavailable','request_already_exists_or_bank_restricted','current_bank_mismatch'] as const;
async function bulkpeErrorCode(error:unknown):Promise<string>{
 try{const context=(error as {context?:unknown}).context;if(context instanceof Response){const body=await context.clone().json() as {error?:unknown};if(typeof body?.error==='string'&&(BULKPE_ERRORS as readonly string[]).includes(body.error))return body.error;}}catch{/* Unreadable refusal stays generic. */}
 return 'unavailable';
}
export function makeBulkpeWorkerApi(accountId:string):BulkpeApi{return async body=>{
 if(body.action!=='current'&&!BULKPE_PRODUCTION_ENABLED)throw Error('disabled');
 const start=await supabase.auth.getSession();const session=start.data.session;
 if(!accountId||!session||session.user.id!==accountId)throw Error('not_signed_in');
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
 try{const {data,error}=await supabase.functions.invoke('worker-bank-verification',{body,signal:controller.signal,headers:{Authorization:`Bearer ${session.access_token}`}});if(error)throw Error(await bulkpeErrorCode(error));
 if((await supabase.auth.getSession()).data.session?.user.id!==accountId)throw Error('account_changed');return data;}finally{clearTimeout(timer);}
};}
/** An unbound API can never act on an account; the bank screen constructs its own pinned adapter. */
export const bulkpeApi:BulkpeApi=makeBulkpeWorkerApi('');
/** Per-screen single flight, with a sticky create latch even after unknown/network outcomes. */
export class BulkpeWorkerFlow{
 private busy=false;private registering=false;private attempted=false;private view:BulkpeView|null=null;
 constructor(private api:BulkpeApi,private releaseEnabled=false,readonly accountId=''){}
 async current(){if(this.busy)return this.view;this.busy=true;try{this.view=parseBulkpeView(await this.api({action:'current'}));return this.view;}finally{this.busy=false;}}
 async create(consent:boolean){
  if(!consent||!this.releaseEnabled||this.busy||this.attempted||!this.view?.enabled||!this.view.can_create||this.view.state!=='not_started')throw Error('not_ready');
  this.attempted=true;this.busy=true;
  try{const raw=await this.api({action:'create',consent:true,consent_version:BULKPE_CONSENT_VERSION,confirmation:BULKPE_CONFIRMATION});this.view=parseBulkpeView(raw);return this.view;}finally{this.busy=false;}
 }
 async confirm(confirmed:boolean){
  if(!confirmed||!this.releaseEnabled||this.busy||!this.view?.enabled||this.view.state!=='verified_candidate'||!this.view.confirmation_required||!this.view.request_id)throw Error('not_ready');
  this.busy=true;try{await this.api({action:'confirm',request_id:this.view.request_id,confirm_bank:true});this.view=parseBulkpeView(await this.api({action:'current'}));return this.view;}finally{this.busy=false;}
 }
 /** Server-side handoff of the confirmed candidate; the browser never holds or sends full bank fields. Idempotent on the server. */
 async register(details:BulkpeRegistration){
  if(!this.releaseEnabled||this.registering||this.view?.state!=='confirmed'||!this.view.request_id)throw Error('not_ready');
  this.registering=true;try{return await this.api({action:'register',request_id:this.view.request_id,...details});}finally{this.registering=false;}
 }
 get canCreate(){return this.releaseEnabled&&!this.attempted&&!this.busy&&this.view?.state==='not_started'&&this.view.enabled&&this.view.can_create;}
 get creationAttempted(){return this.attempted;}
 get snapshot(){return this.view;}
}