import { supabase } from '@/integrations/supabase/client';
import { bankVerificationStagingEnabled, boundedBankRead, isVerificationId } from './bankVerification';

/** Admin 43d991d5: only authenticated isolated drafts; no client worker identity. */
export type OnboardingAction = { action: 'prepare'; full_name: string } | { action: 'current' } | { action: 'complete'; service_types: string[]; community: string; session_id: string | null };
export type OnboardingReply = { state: 'draft'|'completed'|'registered'; workerId: string | null; error: null } | { state: null; workerId: null; error: string };
export type OnboardingTransport = { invoke(body: OnboardingAction): Promise<unknown> };
export type ApplicantDetails = { fullName: string; services: string[]; community: string };
export const ONBOARDING_UNAVAILABLE = 'Could not reach Didi Now. Please try again.';
export function parseOnboardingReply(raw: unknown): OnboardingReply {
 const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
 if(o.simulated===true) return {state:null,workerId:null,error:'onboarding_unavailable'};
 const err = o.error && typeof o.error === 'object' ? (o.error as Record<string, unknown>).code : null;
 if (typeof err === 'string') return {state:null,workerId:null,error:err};
 if (o.onboarding_state === 'registered' && o.worker_id === undefined) return {state:'registered',workerId:null,error:null};
 if (!isVerificationId(o.worker_id) || !['draft','completed'].includes(String(o.onboarding_state)) || (o.onboarding_state === 'draft' && o.restricts_work !== true) || (o.onboarding_state === 'completed' && o.ok !== true && o.restricts_work !== false)) return {state:null,workerId:null,error:'onboarding_unavailable'};
 return {state:o.onboarding_state as 'draft'|'completed',workerId:o.worker_id,error:null};
}
export function makeOnboardingTransport(accountId: string): OnboardingTransport {
 return { async invoke(body) {
  if (!bankVerificationStagingEnabled()) return {error:{code:'onboarding_disabled'}};
  const start = await supabase.auth.getSession();
  if (start.data.session?.user.id !== accountId) return {error:{code:'unauthorized'}};
  const result = await supabase.functions.invoke('worker-bank-onboarding',{body,headers:{Authorization:`Bearer ${start.data.session.access_token}`}});
  if ((await supabase.auth.getSession()).data.session?.user.id !== accountId) return {error:{code:'unauthorized'}};
  if (result.error) {
   const response = result.error.context;
   if (response instanceof Response) { try { return await response.clone().json(); } catch { /* sanitized */ } }
   return {error:{code:'onboarding_unavailable'}};
  }
  return result.data;
 }};
}
/** Single-flight completion. On uncertainty replay the same complete; never register_worker_v2. */
export class WorkerBankOnboarding {
 private inFlight: Promise<OnboardingReply> | null = null;
 constructor(private api: OnboardingTransport) {}
 call(body: OnboardingAction): Promise<OnboardingReply> {
  if (this.inFlight) return this.inFlight;
  this.inFlight = (async()=>{const raw=await boundedBankRead(this.api.invoke(body));const parsed=parseOnboardingReply(raw);return body.action==='complete' && (raw as {ok?:unknown}|null)?.ok!==true ? {state:null,workerId:null,error:'onboarding_unavailable'} as OnboardingReply : parsed;})().finally(()=>{this.inFlight=null;});
  return this.inFlight;
 }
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