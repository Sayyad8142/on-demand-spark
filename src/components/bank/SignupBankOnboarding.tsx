import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {SignupBankSetup} from './SignupBankSetup';
import {BankDetailsForm} from './BankDetailsForm';
import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {WorkerBankOnboarding,ONBOARDING_UNAVAILABLE,type ApplicantDetails,type OnboardingTransport} from '@/lib/workerBankOnboarding';
import {boundedBankRead,parseVerificationReply,type BankVerificationTransport,type VerificationSession} from '@/lib/bankVerification';
import type {BankInput} from '@/lib/bankOnboarding';
import {submitMyBankDetails,type SubmitBankOutcome} from '@/lib/bankSelfService';

/** Same approved screens, with Admin-owned draft/complete lifecycle. */
export function SignupBankOnboarding({accountId,applicant,onboardingApi,verificationApi,simulated=false,onCompleted,submitManual=submitMyBankDetails}: {
 accountId:string;applicant:ApplicantDetails;onboardingApi:OnboardingTransport;verificationApi:BankVerificationTransport;simulated?:boolean;onCompleted:()=>void;
 submitManual?:(bank:BankInput & {bankName:string})=>Promise<SubmitBankOutcome>;
}) {
 useWorkerLanguage();
 const alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[accountId]);
 const flow=useMemo(()=>new WorkerBankOnboarding(onboardingApi),[onboardingApi]);
 const [mode,setMode]=useState<'upi'|'scan'|'manual'|null>(null);
 const [step,setStep]=useState(2);const [approved,setApproved]=useState<VerificationSession|null>(null);
 const [manual,setManual]=useState<(BankInput & {bankName:string})|null>(null);
 const [message,setMessage]=useState<string|null>(null);
 const finishLock=useRef(false);
 const query=useQuery({queryKey:['bank-applicant-state',accountId,onboardingApi],queryFn:async()=>{const current=await flow.call({action:'current'});return current.state==='registered'?flow.call({action:'prepare',full_name:applicant.fullName}):current;},retry:false,staleTime:0,gcTime:0,refetchOnWindowFocus:false});
 useEffect(()=>{if(query.data?.state==='completed' && alive.current) onCompleted();},[query.data,onCompleted]);
 const finish=useMutation({mutationFn:async()=>{
  if(finishLock.current) return;
  finishLock.current=true;
  try {
  setMessage(null);
  // Re-read the exact own session before sending any candidate to complete.
  if (approved) {
   const checked=parseVerificationReply(await boundedBankRead(verificationApi.invoke({action:'status',session_id:approved.id})));
   if (checked.error || !checked.session || checked.session.id!==approved.id || !['confirmed','applied'].includes(checked.session.state)) {setMessage(ONBOARDING_UNAVAILABLE);return;}
  }
  const result=await flow.call({action:'complete',service_types:applicant.services,community:applicant.community,session_id:approved?.id??null});
  if(!alive.current) return;
  if (result.error || result.state!=='completed') {setMessage(ONBOARDING_UNAVAILABLE);return;}
  // Draft endpoint accepts no raw bank input. Existing manual RPC runs only AFTER
  // confirmed registration, in the isolated target whose provider registration is OFF.
  if (manual) {
   const saved=await boundedBankRead(submitManual(manual));
   if (!saved?.ok) {setMessage('Could not save bank details. Please try again.');return;}
   setManual(null);
  }
  if(alive.current){setStep(4);onCompleted();}
  } finally {finishLock.current=false;}
 }});
 const approve=useCallback((bank:VerificationSession)=>{setApproved(bank);setManual(null);},[]);
 const later=()=>{setApproved(null);setManual(null);setStep(3);};
 const captureManual=async(bank:BankInput & {bankName:string}):Promise<SubmitBankOutcome>=>{setApproved(null);setManual({...bank});return {ok:true,outcome:'submitted',bank:null};};
 const form=(kind:'scan'|'manual')=><BankDetailsForm setupMode={kind} submitBank={captureManual} onSubmitted={()=>setStep(3)}/>;
 if (query.isPending) return <p role="status">{displayText('Checking...')}</p>;
 if (query.data?.error || !query.data) return <section className="space-y-3"><p role="status">{displayText(ONBOARDING_UNAVAILABLE)}</p><Button type="button" onClick={()=>void query.refetch()}>{displayText('Check status')}</Button></section>;
 return <div className="space-y-3" data-testid="signup-bank-onboarding">
  {step===2 ? <><p className="text-right text-xs text-muted-foreground">{displayText('Step 2 of 3')}</p>
   {!approved ? <SignupBankSetup disabled={finish.isPending} accountId={accountId} transport={verificationApi} simulated={simulated} onboarding onMode={setMode} onLater={later} onApproved={approve} scan={null} fields={mode==='scan'||mode==='manual'?form(mode):null}/> :
    <section className="space-y-2 rounded-xl border p-4" data-testid="approved-signup-bank"><h3 className="font-semibold">{displayText('Approved bank details')}</h3>{[approved.holder,approved.bank,approved.masked,approved.ifsc].map((v,i)=><p key={i}>{v}</p>)}<Button type="button" onClick={()=>setStep(3)}>{displayText('Continue')}</Button><Button type="button" variant="ghost" onClick={()=>setApproved(null)}>{displayText('Choose another bank option')}</Button></section>}
  </> : step===3 ? <section className="space-y-3 rounded-3xl border bg-card p-4 shadow-sm"><h2 className="text-xl font-bold">{displayText('Registration')}</h2><p>{applicant.fullName}</p>{approved && <p>{approved.holder} · {approved.masked}</p>}{!approved && !manual && <p className="text-xs text-muted-foreground">{displayText('You can add bank details later to receive payments.')}</p>}
   <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" disabled={finish.isPending} onClick={()=>setStep(2)}>{displayText('Back')}</Button><Button type="button" disabled={finish.isPending} onClick={()=>finish.mutate()}>{displayText(finish.isPending?'Checking...':'Complete registration')}</Button></div>
  </section> : <p role="status">{displayText(simulated?'Simulated registration complete':'Registration completed')}</p>}
  {(message || finish.isError) && <p role="status" className="text-sm">{displayText(message??ONBOARDING_UNAVAILABLE)}</p>}
 </div>;
}