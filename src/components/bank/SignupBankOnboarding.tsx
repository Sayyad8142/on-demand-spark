import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {SignupBankSetup,type BankSetupMode} from './SignupBankSetup';
import type {UpdTransport} from '@/lib/upiPennyDrop';
import {BankDetailsForm,type BankFormDraft} from './BankDetailsForm';
import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {WorkerBankOnboarding,ONBOARDING_UNAVAILABLE,type ApplicantDetails,type OnboardingTransport,ManualBankOnboarding,type ManualBankCandidate,completeVerifiedBank,completeBankFreeDraft} from '@/lib/workerBankOnboarding';
import {boundedBankRead,parseVerificationReply,verificationNameMismatch,type BankVerificationTransport,type VerificationSession} from '@/lib/bankVerification';
import type {BankInput} from '@/lib/bankOnboarding';
import {type SubmitBankOutcome} from '@/lib/bankSelfService';
import {BankOptionalRegistration} from './BankOptionalRegistration';

/** Same approved screens, with Admin-owned draft/complete lifecycle. */
export function SignupBankOnboarding({accountId,applicant,onboardingApi,verificationApi,upiPennyDropApi,intentOption=false,simulated=false,onCompleted,submitManual,scanDocument}: {
 /** Sandbox-only UPI ID check. It has no path to `approved`, a manual candidate or `complete`. */
 upiPennyDropApi?:UpdTransport;intentOption?:boolean;
 accountId:string;applicant:ApplicantDetails;onboardingApi:OnboardingTransport;verificationApi:BankVerificationTransport;simulated?:boolean;onCompleted:()=>void;
 scanDocument?:typeof import("@/lib/passbookScan").scanPassbook;
 submitManual?:(bank:BankInput & {bankName:string})=>Promise<SubmitBankOutcome>;
}) {
 useWorkerLanguage();
 const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[accountId]);
 const flow=useMemo(()=>new WorkerBankOnboarding(onboardingApi),[onboardingApi]);
 const [mode,setMode]=useState<BankSetupMode>(null);
 const [step,setStep]=useState(2);const [approved,setApproved]=useState<VerificationSession|null>(null);
 const [manual,setManual]=useState<ManualBankCandidate|null>(null);
 const manualFlow=useMemo(()=>new ManualBankOnboarding(onboardingApi),[onboardingApi]);
 const scanUsed=useRef(false);const recoveredManual=useRef(false);
 const [message,setMessage]=useState<string|null>(null);
 const [bankBusy,setBankBusy]=useState(false);
 const finishLock=useRef(false);const draftRef=useRef<BankFormDraft|null>(null);
 const query=useQuery({queryKey:['bank-applicant-state',accountId,onboardingApi],queryFn:async()=>{const current=await flow.call({action:'current'});return current.state==='registered'?flow.call({action:'prepare',full_name:applicant.fullName}):current;},retry:false,staleTime:0,gcTime:0,refetchOnWindowFocus:false});
 useEffect(()=>{if(query.data?.state==='completed' && alive.current) onCompleted();else if(query.data?.state==='draft' && query.data.manualBank?.confirmed && !recoveredManual.current){recoveredManual.current=true;setManual(query.data.manualBank);setStep(3);}},[query.data,onCompleted,manual,approved]);
 const finish=useMutation({mutationFn:async()=>{
  if(finishLock.current) return;
  if(!completeVerifiedBank(approved) && !manual) {setMessage('Please enter your bank details again.');return;}
  finishLock.current=true;
  try {
  setMessage(null);
  // Re-read the exact own session before sending any candidate to complete.
  if (approved) {
   const checked=parseVerificationReply(await boundedBankRead(verificationApi.invoke({action:'status',session_id:approved.id})));
   if (checked.error || !completeVerifiedBank(checked.session) || checked.session?.id!==approved.id || checked.session?.provider!==approved.provider || (verificationNameMismatch(checked.session,applicant.fullName) && !checked.session?.reviewedByAdmin)) {setMessage(ONBOARDING_UNAVAILABLE);return;}
  }
  const result=await flow.call({action:'complete',service_types:applicant.services,community:applicant.community,session_id:approved?.id??null,...(manual?{manual_candidate_id:manual.id}:{})});
  if(!alive.current) return;
  if (result.error || result.state!=='completed') {setMessage(ONBOARDING_UNAVAILABLE);return;}
  if(alive.current){setStep(4);onCompleted();}
  } finally {finishLock.current=false;}
 }});
 const approve=useCallback((bank:VerificationSession)=>{if(completeVerifiedBank(bank) && (!verificationNameMismatch(bank,applicant.fullName) || bank.reviewedByAdmin)){setApproved(bank);setManual(null);}},[applicant.fullName]);
 const captureManual=async(bank:BankInput & {bankName:string}):Promise<SubmitBankOutcome>=>{
  // Legacy injected submitters cannot authorize the real onboarding contract.
  if(submitManual){const result=await submitManual(bank);if(!result.ok)return result;}
  const candidate=await manualFlow.submit(bank,scanUsed.current?'passbook_scan':'manual');
  if(candidate && alive.current){setApproved(null);setManual(candidate);return {ok:true,outcome:'submitted',bank:null};}
  return {ok:false,error:alive.current?'unavailable':'not_signed_in'};
 };
 const form=(kind:'scan'|'manual')=><BankDetailsForm setupMode={kind} onBusyChange={setBankBusy} draftRef={draftRef} scanDocument={scanDocument} onScanDetected={()=>{scanUsed.current=true;}} submitBank={captureManual} onSubmitted={()=>setStep(3)}/>;
 if (query.isPending) return <p role="status">{displayText('Checking...')}</p>;
 if (query.data?.error || !query.data) return <section className="space-y-3"><p role="status">{displayText(ONBOARDING_UNAVAILABLE)}</p><Button type="button" onClick={()=>void query.refetch()}>{displayText('Check status')}</Button><BankOptionalRegistration accountId={accountId} applicant={applicant} onCompleted={onCompleted}/></section>;
 return <div className="space-y-3" data-testid="signup-bank-onboarding">
  {step===2 ? <><p className="text-right text-xs text-muted-foreground">{displayText('Step 2 of 3')}</p>
   {!approved ? <SignupBankSetup disabled={finish.isPending || bankBusy} accountId={accountId} transport={verificationApi} simulated={simulated} onboarding onMode={setMode} onApproved={approve} upiPennyDrop={upiPennyDropApi} registeredName={applicant.fullName} intentOption={intentOption} scan={null} fields={mode==='scan'||mode==='manual'?form(mode):null}/> :
    <section className="space-y-2 rounded-xl border p-4" data-testid="approved-signup-bank"><h3 className="font-semibold">{displayText('Approved bank details')}</h3>{[approved.holder,approved.bank,approved.masked,approved.ifsc].map((v,i)=><p key={i}>{v}</p>)}<div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"><Button type="button" className="mx-auto flex h-12 w-full max-w-md rounded-xl font-semibold" onClick={()=>setStep(3)}>{displayText('Save & Continue')}</Button></div><Button type="button" variant="ghost" onClick={()=>setApproved(null)}>{displayText('Choose another bank option')}</Button></section>}
  </> : step===3 ? <section className="space-y-3 rounded-3xl border bg-card p-4 shadow-sm"><h2 className="text-xl font-bold">{displayText('Registration')}</h2><p>{applicant.fullName}</p>{approved && <p>{approved.holder} · {approved.masked}</p>}{manual && <p>{manual.holder} · {manual.masked}</p>}
   <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" disabled={finish.isPending} onClick={()=>setStep(2)}>{displayText('Back')}</Button><Button type="button" className="h-auto min-h-11 whitespace-normal px-2 py-2 text-xs" disabled={finish.isPending || (!completeVerifiedBank(approved) && !manual)} onClick={()=>finish.mutate()}>{displayText(finish.isPending?'Checking...':'Complete registration')}</Button></div>
  </section> : <p role="status">{displayText(simulated?'Simulated registration complete':'Registration completed')}</p>}
  {step===2 && !mode && !manual && !approved && query.data.state==='draft' && <BankOptionalRegistration accountId={accountId} applicant={applicant} onCompleted={onCompleted} disabled={bankBusy||finish.isPending} onBusyChange={setBankBusy} completeDraft={()=>completeBankFreeDraft(accountId,applicant,onboardingApi)}/>}
  {(message || finish.isError) && <p role="status" className="text-sm">{displayText(message??ONBOARDING_UNAVAILABLE)}</p>}
 </div>;
}