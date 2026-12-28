import {useEffect,useMemo,useRef,useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {SignupBankSetup,type BankSetupMode} from './SignupBankSetup';
import type {UpdTransport} from '@/lib/upiPennyDrop';
import {BankDetailsForm,type BankFormDraft} from './BankDetailsForm';
import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {WorkerBankOnboarding,ONBOARDING_UNAVAILABLE,type ApplicantDetails,type OnboardingTransport,ManualBankOnboarding,type ManualBankCandidate,completeBankFreeDraft} from '@/lib/workerBankOnboarding';
import {type BankVerificationTransport} from '@/lib/bankVerification';
import type {BankInput} from '@/lib/bankOnboarding';
import {type SubmitBankOutcome} from '@/lib/bankSelfService';
import {BankOptionalRegistration} from './BankOptionalRegistration';

/** Same approved screens, with Admin-owned draft/complete lifecycle. */
export function SignupBankOnboarding({accountId,applicant,onboardingApi,verificationApi,upiPennyDropApi,intentOption=false,simulated=false,onCompleted,submitManual,scanDocument,readBankPolicy,completeSkippedDraft}: {
 /** Sandbox-only UPI ID check. It has no path to `approved`, a manual candidate or `complete`. */
 upiPennyDropApi?:UpdTransport;intentOption?:boolean;
 accountId:string;applicant:ApplicantDetails;onboardingApi:OnboardingTransport;verificationApi:BankVerificationTransport;simulated?:boolean;onCompleted:()=>void;
 readBankPolicy?:typeof import('@/lib/upiOnboarding').readRegistrationBankPolicy;completeSkippedDraft?:()=>Promise<import('@/lib/workerBankOnboarding').OnboardingReply>;
 scanDocument?:typeof import("@/lib/passbookScan").scanPassbook;
 submitManual?:(bank:BankInput & {bankName:string})=>Promise<SubmitBankOutcome>;
}) {
 useWorkerLanguage();
 const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[accountId]);
 const flow=useMemo(()=>new WorkerBankOnboarding(onboardingApi),[onboardingApi]);
 const [mode,setMode]=useState<BankSetupMode>(null);
 const [step,setStep]=useState(2);
 const [manual,setManual]=useState<ManualBankCandidate|null>(null);
 const manualFlow=useMemo(()=>new ManualBankOnboarding(onboardingApi),[onboardingApi]);
 const scanUsed=useRef(false);const recoveredManual=useRef(false);
 const [message,setMessage]=useState<string|null>(null);
 const [bankBusy,setBankBusy]=useState(false);
 const finishLock=useRef(false);const draftRef=useRef<BankFormDraft|null>(null);
 const query=useQuery({queryKey:['bank-applicant-state',accountId,onboardingApi],queryFn:async()=>{const current=await flow.call({action:'current'});return current.state==='registered'?flow.call({action:'prepare',full_name:applicant.fullName}):current;},retry:false,staleTime:0,gcTime:0,refetchOnWindowFocus:false});
 useEffect(()=>{if(query.data?.state==='completed' && alive.current) onCompleted();else if(query.data?.state==='draft' && query.data.manualBank?.confirmed && !recoveredManual.current){recoveredManual.current=true;setManual(query.data.manualBank);setStep(3);}},[query.data,onCompleted,manual]);
 const finish=useMutation({mutationFn:async()=>{
  if(finishLock.current) return;
  if(!manual) {setMessage('Please enter your bank details again.');return;}
  finishLock.current=true;
  try {
  setMessage(null);
  const result=await flow.call({action:'complete',service_types:applicant.services,community:applicant.community,session_id:null,...(manual?{manual_candidate_id:manual.id}:{})});
  if(!alive.current) return;
  if (result.error || result.state!=='completed') {setMessage(ONBOARDING_UNAVAILABLE);return;}
  if(alive.current){setStep(4);onCompleted();}
  } finally {finishLock.current=false;}
 }});
 const captureManual=async(bank:BankInput & {bankName:string}):Promise<SubmitBankOutcome>=>{
  // Legacy injected submitters cannot authorize the real onboarding contract.
  if(submitManual){const result=await submitManual(bank);if(!result.ok)return result;}
  const candidate=await manualFlow.submit(bank,scanUsed.current?'passbook_scan':'manual');
  if(candidate && alive.current){setManual(candidate);return {ok:true,outcome:'submitted',bank:null};}
  return {ok:false,error:alive.current?'unavailable':'not_signed_in'};
 };
 const beforeSkip=()=>{const values=draftRef.current?.values;return !values || !Object.values(values).some(value=>value.trim()) || window.confirm(displayText('Skip without saving these bank details? Your entered details will not be submitted.'));};
 const form=(kind:'scan'|'manual')=><BankDetailsForm setupMode={kind} onBusyChange={setBankBusy} draftRef={draftRef} scanDocument={scanDocument} onScanDetected={()=>{scanUsed.current=true;}} submitBank={captureManual} onSubmitted={()=>setStep(3)}/>;
 if (query.isPending) return <p role="status">{displayText('Checking...')}</p>;
 if (query.data?.error || !query.data) return <section className="space-y-3"><p role="status">{displayText(ONBOARDING_UNAVAILABLE)}</p><Button type="button" onClick={()=>void query.refetch()}>{displayText('Check status')}</Button><BankOptionalRegistration accountId={accountId} applicant={applicant} onCompleted={onCompleted}/></section>;
 return <div className="space-y-3" data-testid="signup-bank-onboarding">
  {step===2 ? <><p className="text-right text-xs text-muted-foreground">{displayText('Step 2 of 3')}</p>
   <SignupBankSetup disabled={finish.isPending || bankBusy} onMode={setMode} scan={null} fields={mode==='scan'||mode==='manual'?form(mode):null}/>

  </> : step===3 ? <section className="space-y-3 rounded-3xl border bg-card p-4 shadow-sm"><h2 className="text-xl font-bold">{displayText('Registration')}</h2><p>{applicant.fullName}</p>{manual && <p>{manual.holder} · {manual.masked}</p>}
   <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" disabled={finish.isPending} onClick={()=>setStep(2)}>{displayText('Back')}</Button><Button type="button" className="h-auto min-h-11 whitespace-normal px-2 py-2 text-xs" disabled={finish.isPending || !manual} onClick={()=>finish.mutate()}>{displayText(finish.isPending?'Checking...':'Complete registration')}</Button></div>
  </section> : <p role="status">{displayText(simulated?'Simulated registration complete':'Registration completed')}</p>}
  {step===2 && query.data.state==='draft' && <BankOptionalRegistration accountId={accountId} applicant={applicant} readBankPolicy={readBankPolicy} onCompleted={()=>{setStep(4);onCompleted();}} disabled={bankBusy||finish.isPending} beforeSkip={beforeSkip} onBusyChange={setBankBusy} completeDraft={completeSkippedDraft??(()=>completeBankFreeDraft(accountId,applicant,onboardingApi))}/>}
  {(message || finish.isError) && <p role="status" className="text-sm">{displayText(message??ONBOARDING_UNAVAILABLE)}</p>}
 </div>;
}