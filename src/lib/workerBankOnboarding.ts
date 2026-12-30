import { REGISTRATION_ERROR_TEXT, REGISTRATION_ERRORS } from './bankOnboarding';
import {boundedRead} from './requestTimeout';
import { supabase } from '@/integrations/supabase/client';
import { validateRequiredSignupBank, type BankInput } from './bankValidation';
import { boundedBankRead, isVerificationId } from './bankVerification';
import {revalidateSignInEligibility} from './loginEligibility';
import {readRegistrationBankPolicy,samePayoutSession} from './upiOnboarding';
import {captureStartupScope} from './startupSession';

/** Admin 76f90eb1: authenticated drafts and server-owned encrypted manual candidates. */
export type OnboardingBank = BankInput & { bankName: string };
export type ManualBankCandidate = {id:string; source:'manual'|'passbook_scan'; holder:string; bank:string; masked:string; ifsc:string; confirmed:boolean; applied:boolean};
export type OnboardingAction = { action: 'prepare'; full_name: string } | { action: 'current' } | {action:'save_manual'; request_id:string; source:'manual'|'passbook_scan'; account_number:string; confirm_account_number:string; ifsc:string; holder_name:string; bank_name:string} | {action:'confirm_manual'; candidate_id:string; confirm:true} | { action: 'complete'; service_types: string[]; community: string; session_id: string | null; manual_candidate_id?:string|null };
export type OnboardingReply = { state: 'draft'|'completed'|'registered'; workerId: string | null; error: null; manualBank?:ManualBankCandidate|null } | { state: null; workerId: null; error: string; manualBank?:null };
export type OnboardingTransport = { invoke(body: OnboardingAction): Promise<unknown> };
export type ApplicantDetails = { fullName: string; services: string[]; community: string };
export const ONBOARDING_UNAVAILABLE = 'Could not reach Didi Now. Please try again.';
export function onboardingErrorText(code: string | null | undefined): string {
 return (REGISTRATION_ERRORS as readonly string[]).includes(code ?? '') ? REGISTRATION_ERROR_TEXT[code as keyof typeof REGISTRATION_ERROR_TEXT] : ONBOARDING_UNAVAILABLE;
}
export function parseOnboardingReply(raw: unknown): OnboardingReply {
 const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
 if(o.simulated===true || o.sandbox===true || o.sandbox_bank_not_registrable===true) return {state:null,workerId:null,error:'onboarding_unavailable'};
 const err = o.error && typeof o.error === 'object' ? (o.error as Record<string, unknown>).code : null;
 const code = typeof o.error === 'string' ? o.error : err;
 if (typeof code === 'string') return {state:null,workerId:null,error:code};
 if (typeof err === 'string') return {state:null,workerId:null,error:err};
 if (o.onboarding_state === 'registered' && o.worker_id === undefined) return {state:'registered',workerId:null,error:null};
 if (!isVerificationId(o.worker_id) || !['draft','completed'].includes(String(o.onboarding_state)) || (o.onboarding_state === 'draft' && o.restricts_work !== true) || (o.onboarding_state === 'completed' && o.ok !== true && o.restricts_work !== false)) return {state:null,workerId:null,error:'onboarding_unavailable'};
 return {state:o.onboarding_state as 'draft'|'completed',workerId:o.worker_id,error:null,manualBank:parseManualBankCandidate(o.manual_bank)};
}
export function makeOnboardingTransport(accountId: string): OnboardingTransport {
 return { async invoke(body) {
  const scope=captureStartupScope(accountId);
  const start = await boundedRead(()=>supabase.auth.getSession(),scope.signal);
  const session=start.data.session;
  if (!scope.current() || start.error || session?.user.id !== accountId || !session.access_token) return {error:{code:'unauthorized'}};
  const result = await boundedRead(signal=>supabase.functions.invoke('worker-bank-onboarding',{body,signal,headers:{Authorization:`Bearer ${session.access_token}`}}),scope.signal);
  const current=await boundedRead(()=>supabase.auth.getSession(),scope.signal);
  if (!scope.current() || current.error || current.data.session?.user.id !== accountId || current.data.session.access_token!==session.access_token) return {error:{code:'unauthorized'}};
  if (result.error) {
   const response = result.error.context;
   if (response instanceof Response) { if(response.status===404)return {error:{code:'onboarding_not_installed'}}; try { return await response.clone().json(); } catch { /* sanitized */ } }
   return {error:{code:'onboarding_unavailable'}};
  }
  return result.data;
 }};
}
/** Single-flight completion. On uncertainty replay the same complete; never register_worker_v2. */
export class WorkerBankOnboarding {
 private inFlight: {key:string;request:Promise<OnboardingReply>} | null = null;
 constructor(private api: OnboardingTransport, private bankOptional = false) {}
 call(body: OnboardingAction): Promise<OnboardingReply> {
  if (body.action === 'complete' && ((!!body.session_id===!!body.manual_candidate_id && !(this.bankOptional && !body.session_id && !body.manual_candidate_id)) || (body.session_id && !isVerificationId(body.session_id)) || (body.manual_candidate_id && !isVerificationId(body.manual_candidate_id)))) return Promise.resolve({state:null,workerId:null,error:'bank_details_required'});
  const key=JSON.stringify(body);
  // Never let a current/prepare answer satisfy a different operation. A conflicting
  // tap is refused, not queued automatically: the worker may retry after it settles.
  if (this.inFlight) return this.inFlight.key===key ? this.inFlight.request : Promise.resolve({state:null,workerId:null,error:'onboarding_in_progress'});
  const request = (async()=>{try{const raw=await boundedBankRead(this.api.invoke(body));const parsed=parseOnboardingReply(raw);return body.action==='complete' && !parsed.error && (raw as {ok?:unknown}|null)?.ok!==true ? {state:null,workerId:null,error:'onboarding_unavailable'} as OnboardingReply : parsed;}catch{return {state:null,workerId:null,error:'onboarding_unavailable'} as OnboardingReply;}})().finally(()=>{if(this.inFlight?.request===request)this.inFlight=null;});
  this.inFlight={key,request};
  return request;
 }
}
/** An existing draft must complete atomically, never call the insertion RPC. */
export async function completeBankFreeDraft(accountId:string,applicant:ApplicantDetails,api:OnboardingTransport):Promise<OnboardingReply>{
 const policy=await readRegistrationBankPolicy();
 if(!policy || policy.bankRequired || !await samePayoutSession(accountId)) return {state:null,workerId:null,error:'onboarding_unavailable'};
 const result=await new WorkerBankOnboarding(api,true).call({action:'complete',service_types:applicant.services,community:applicant.community,session_id:null});
 return await samePayoutSession(accountId)?result:{state:null,workerId:null,error:'unauthorized'};
}
/** Resume metadata contains no tokens, raw bank values or verification verdicts. */
export function saveApplicant(accountId: string, details: ApplicantDetails) {
 try { sessionStorage.setItem(`bank-applicant:${accountId}`,JSON.stringify({fullName:details.fullName,services:details.services,community:details.community})); } catch { /* no storage */ }
}
export function readApplicant(accountId: string): ApplicantDetails | null {
 try { const o=JSON.parse(sessionStorage.getItem(`bank-applicant:${accountId}`)??'null');
  return o && typeof o.fullName==='string' && o.fullName.length>=2 && o.fullName.length<=100 && typeof o.community==='string' && o.community.length>0 && o.community.length<=100 && Array.isArray(o.services) && o.services.length>0 && o.services.every((s:unknown)=>s==='maid'||s==='bathroom_cleaning') ? {fullName:o.fullName,community:o.community,services:o.services} : null;
 } catch { return null; }
}
export function clearApplicant(accountId: string) { try {sessionStorage.removeItem(`bank-applicant:${accountId}`);} catch { /* no storage */ } }
/** Allowlisted masked metadata only; manual confirmation is never bank verification. */
export function parseManualBankCandidate(raw:unknown):ManualBankCandidate|null {
 const o=raw && typeof raw==='object' ? raw as Record<string,unknown> : {};
 if(o.simulated===true || !isVerificationId(o.candidate_id) || !['manual','passbook_scan'].includes(String(o.method)) || o.bank_verified!==false || typeof o.confirmed!=='boolean' || typeof o.applied!=='boolean' || typeof o.account_holder_name!=='string' || o.account_holder_name.trim().length<2 || typeof o.bank_name!=='string' || o.bank_name.trim().length<2 || !/^XXXX\d{4}$/.test(String(o.account_number_masked)) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(o.ifsc)))return null;
 return {id:o.candidate_id,source:o.method as ManualBankCandidate['source'],holder:o.account_holder_name,bank:o.bank_name,masked:String(o.account_number_masked),ifsc:String(o.ifsc),confirmed:o.confirmed,applied:o.applied};
}
/** Save/replay one exact request, then confirm the worker-reviewed fields. Memory only. */
export class ManualBankOnboarding {
 private request:Extract<OnboardingAction,{action:'save_manual'}>|null=null;
 private inFlight:Promise<ManualBankCandidate|null>|null=null;
 constructor(private api:OnboardingTransport){}
 submit(bank:OnboardingBank,source:ManualBankCandidate['source']):Promise<ManualBankCandidate|null>{
  if(validateRequiredSignupBank(bank) || bank.holder.trim().length>100 || bank.bankName.trim().length>100)return Promise.resolve(null);
  if(this.inFlight)return this.inFlight;
  const fields={source,account_number:bank.account.trim(),confirm_account_number:bank.confirmation.trim(),ifsc:bank.ifsc.trim().toUpperCase(),holder_name:bank.holder.trim(),bank_name:bank.bankName.trim()};
  if(!this.request || Object.entries(fields).some(([key,value])=>this.request?.[key as keyof typeof fields]!==value))this.request={action:'save_manual',request_id:crypto.randomUUID(),...fields};
  const request=this.request;
  this.inFlight=(async()=>{try{
   const saved=parseManualBankCandidate(await boundedBankRead(this.api.invoke(request)));
   if(!saved || saved.id!==request.request_id || saved.source!==source || saved.holder!==fields.holder_name || saved.bank!==fields.bank_name || saved.ifsc!==fields.ifsc || saved.masked!==`XXXX${fields.account_number.slice(-4)}`)return null;
   const confirmed=parseManualBankCandidate(await boundedBankRead(this.api.invoke({action:'confirm_manual',candidate_id:saved.id,confirm:true})));
   return confirmed?.confirmed && confirmed.id===saved.id && confirmed.source===saved.source && confirmed.holder===saved.holder && confirmed.bank===saved.bank && confirmed.ifsc===saved.ifsc && confirmed.masked===saved.masked ? confirmed : null;
  }catch{return null;}})().finally(()=>{this.inFlight=null;});
  return this.inFlight;
 }
}
export function completeVerifiedBank(bank: import('./bankVerification').VerificationSession | null): boolean {
 return !!bank && !bank.sandbox && !bank.notRegistrable && bank.provider!=='cashfree_secure_id_sandbox' && ['confirmed','applied'].includes(bank.state) && !!bank.holder?.trim() && !!bank.bank?.trim() && /^XXXX\d{4}$/.test(bank.masked??'') && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(bank.ifsc??'');
}

/** Safe explicit re-entry after process death. Existing server drafts stay authoritative; ordinary
 * bank-optional registration is recoverable only with a same-session not_registered verdict. */
export async function recoverRegistrationApplicant(accountId:string,details:ApplicantDetails,api:OnboardingTransport,
 checks={same:()=>samePayoutSession(accountId),policy:readRegistrationBankPolicy,eligibility:revalidateSignInEligibility},
 operational=async(id:string)=>(await import('./workerOperationalState')).readWorkerOperationalState(id)):Promise<boolean>{
 if(!await checks.same())return false;
 const ownState=await operational(accountId);
 if(ownState.kind==='confirmed'&&ownState.state.status==='fresh_registration_required'){
  if(!await checks.same())return false;
  saveApplicant(accountId,details);return true;
 }
 if(ownState.kind==='confirmed'&&ownState.state.status==='reauthentication_required')return false;
 let result:OnboardingReply;
 try{result=parseOnboardingReply(await boundedRead(()=>api.invoke({action:'prepare',full_name:details.fullName})));}
 catch{result={state:null,workerId:null,error:'onboarding_unavailable'};}
 if(result.error==='onboarding_not_installed'){
  const state=await operational(accountId);
  if(state.kind!=='confirmed' || state.state.status!=='fresh_registration_required' || !await checks.same())return false;
  saveApplicant(accountId,details);return true;
 }
 if(result.error && !['onboarding_unavailable','onboarding_disabled'].includes(result.error))return false;
 if(result.error){const policy=await checks.policy();if(!policy||policy.bankRequired||await checks.eligibility()!=='not_registered')return false;}
 if(!await checks.same())return false;
 saveApplicant(accountId,details);return true;
}
