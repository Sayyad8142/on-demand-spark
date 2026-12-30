import {useMemo,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {BulkpeWorkerVerification} from './BulkpeWorkerVerification';
import {makeBulkpeWorkerApi,parseBulkpeView,BULKPE_PRODUCTION_ENABLED,type BulkpeApi} from '@/lib/bulkpeWorker';
import {SignupBankSetup,type BankSetupMode} from './SignupBankSetup';
import {BankDetailsForm,type BankFormDraft} from './BankDetailsForm';
import {registerFreshWorker,REGISTRATION_ERROR_TEXT,type BankInput} from '@/lib/bankOnboarding';
import {readSessionIdentity} from '@/lib/upiOnboarding';
import type {ApplicantDetails} from '@/lib/workerBankOnboarding';
import type {SubmitBankOutcome} from '@/lib/bankSelfService';
import {displayText} from '@/i18n/display';

/** Fresh applicants: server-verified instant verification first, with passbook and manual entry through the fresh-registration RPC. */
export function FreshBankRegistration({accountId,applicant,onCompleted,bulkpeApi}:{accountId:string;applicant:ApplicantDetails;onCompleted:()=>void;bulkpeApi?:BulkpeApi}){
 const instantApi=useMemo(()=>bulkpeApi??makeBulkpeWorkerApi(accountId),[accountId,bulkpeApi]);
 // Read-only status: never creates a request or a charge. It decides availability and reopens a verification already in progress.
 const instant=useQuery({queryKey:['bulkpe-registration-availability',accountId],queryFn:async()=>parseBulkpeView(await instantApi({action:'current'})),enabled:!!accountId&&(!!bulkpeApi||BULKPE_PRODUCTION_ENABLED),networkMode:'always',retry:false,gcTime:0,staleTime:Infinity,refetchOnWindowFocus:false,refetchOnReconnect:false});
 const instantView=instant.data??null;const instantAvailable=instant.isPending&&instant.fetchStatus!=='idle'?null:!!instantView?.enabled&&(instantView.state!=='not_started'||instantView.can_create);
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
 return <section className="space-y-4" data-testid="fresh-bank-registration"><p className="text-right text-sm">{displayText('Step 2 of 3')}</p><p className="text-base font-semibold">{applicant.fullName}</p><SignupBankSetup required disabled={busy} onMode={setMode} instantAvailable={instantAvailable} resumeInstant={!!instantView?.enabled&&instantView.state!=='not_started'} instant={<BulkpeWorkerVerification key={accountId} accountId={accountId} api={instantApi} registration={{applicant,onCompleted}}/>} scan={null} fields={mode==='manual'||mode==='scan'?<BankDetailsForm key={accountId} setupMode={mode} draftRef={draft} submitBank={submit} onSubmitted={onCompleted} onBusyChange={setBusy}/>:null}/>{error&&<p role="alert" className="text-sm text-destructive">{displayText(error)}</p>}<p className="text-sm text-muted-foreground">{displayText('Bank verification and Admin approval are required before you can go online. Entering bank details does not start verification.')}</p></section>;
}
