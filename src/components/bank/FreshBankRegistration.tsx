import {useRef,useState} from 'react';
import {SignupBankSetup,type BankSetupMode} from './SignupBankSetup';
import {BankDetailsForm,type BankFormDraft} from './BankDetailsForm';
import {registerFreshWorker,REGISTRATION_ERROR_TEXT,type BankInput} from '@/lib/bankOnboarding';
import {readSessionIdentity} from '@/lib/upiOnboarding';
import type {ApplicantDetails} from '@/lib/workerBankOnboarding';
import type {SubmitBankOutcome} from '@/lib/bankSelfService';
import {displayText} from '@/i18n/display';

/** Use the installed fresh-registration RPC; uninstalled BulkPe applicant verification stays unavailable. */
export function FreshBankRegistration({accountId,applicant,onCompleted}:{accountId:string;applicant:ApplicantDetails;onCompleted:()=>void}){
 const [mode,setMode]=useState<BankSetupMode>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState<string|null>(null);
 const draft=useRef<BankFormDraft|null>(null);const completed=useRef(false);
 const submit=async(bank:BankInput & {bankName:string}):Promise<SubmitBankOutcome>=>{
  if(completed.current)return {ok:false,error:'unavailable'};
  const session=await readSessionIdentity();
  if(session?.id!==accountId || !session.phone)return {ok:false,error:'not_signed_in'};
  setError(null);
  const result=await registerFreshWorker({fullName:applicant.fullName,services:applicant.services,community:applicant.community,phone:session.phone,accountId,bank});
  if(!result.ok){setError(REGISTRATION_ERROR_TEXT['error' in result?result.error:'unknown']);return {ok:false,error:'unavailable'};}
  completed.current=true;return {ok:true,outcome:'submitted',bank:null};
 };
 return <section className="space-y-4" data-testid="fresh-bank-registration"><p className="text-right text-sm">{displayText('Step 2 of 3')}</p><p className="text-base font-semibold">{applicant.fullName}</p><SignupBankSetup required disabled={busy} onMode={setMode} scan={null} fields={mode==='manual'||mode==='scan'?<BankDetailsForm key={accountId} setupMode={mode} draftRef={draft} submitBank={submit} onSubmitted={onCompleted} onBusyChange={setBusy}/>:null}/>{error&&<p role="alert" className="text-sm text-destructive">{displayText(error)}</p>}<p className="text-sm text-muted-foreground">{displayText('Bank verification and Admin approval are required before you can go online. Entering bank details does not start verification.')}</p></section>;
}
