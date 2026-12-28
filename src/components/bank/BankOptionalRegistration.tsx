import {useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {readRegistrationBankPolicy,readSessionIdentity} from '@/lib/upiOnboarding';
import {registerWorkerWithoutBank,REGISTRATION_ERROR_TEXT} from '@/lib/bankOnboarding';
import type {ApplicantDetails} from '@/lib/workerBankOnboarding';
import {displayText} from '@/i18n/display';
import {revalidateSignInEligibility} from '@/lib/loginEligibility';
import type {OnboardingReply} from '@/lib/workerBankOnboarding';

/** Separate, explicit ordinary registration; never consumes verification evidence. */
export function BankOptionalRegistration({accountId,applicant,onCompleted,disabled=false,onBusyChange,completeDraft,beforeSkip,readBankPolicy=readRegistrationBankPolicy}:{accountId:string;applicant:ApplicantDetails;onCompleted:()=>void;disabled?:boolean;onBusyChange?:(busy:boolean)=>void;completeDraft?:()=>Promise<OnboardingReply>;beforeSkip?:()=>boolean;readBankPolicy?:typeof readRegistrationBankPolicy}) {
 const policy=useQuery({queryKey:['registration-bank-policy',accountId],queryFn:()=>readBankPolicy(),retry:false,staleTime:0,gcTime:0});
 const eligibility=useQuery({queryKey:['registration-no-draft',accountId],queryFn:()=>revalidateSignInEligibility(),enabled:!completeDraft,retry:false,staleTime:0,gcTime:0});
 const lock=useRef(false);const [busy,setBusy]=useState(false);const [error,setError]=useState<string|null>(null);
 const complete=async()=>{
  if(lock.current || disabled || (beforeSkip && !beforeSkip()))return;
  lock.current=true;setBusy(true);onBusyChange?.(true);setError(null);
  try {
   if(completeDraft){const result=await completeDraft();if(result.state==='completed'&&!result.error)onCompleted();else setError(REGISTRATION_ERROR_TEXT.unknown);return;}
   const identity=await readSessionIdentity();
   if(identity?.id!==accountId || !identity.phone){setError(REGISTRATION_ERROR_TEXT.not_signed_in);return;}
   const result=await registerWorkerWithoutBank({...applicant,phone:identity.phone,accountId});
   if(result.ok)onCompleted();else if ('error' in result) setError(REGISTRATION_ERROR_TEXT[result.error]);
  } catch {setError(REGISTRATION_ERROR_TEXT.unknown);} finally {lock.current=false;setBusy(false);onBusyChange?.(false);}
 };
 if(!policy.data || policy.data.bankRequired || (!completeDraft && eligibility.data!=='not_registered'))return null;
 return <section className="space-y-2 rounded-xl border p-3">
  <p className="text-sm">{displayText("Don't have your bank details now? You can start working after approval. Your earnings will be held safely until you add your bank account.")}</p>
  <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" disabled={disabled||busy} onClick={()=>void complete()}>{displayText(busy?'Checking...':'Skip for Now')}</Button>
  {error&&<p role="status" className="text-sm text-destructive">{displayText(error)}</p>}
 </section>;
}