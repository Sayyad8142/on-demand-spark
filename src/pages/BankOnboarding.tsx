import {refreshOperationalStateAfterRegistration,readWorkerOperationalState} from '@/lib/workerOperationalState';
import {useEffect,useMemo,useState,useCallback,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {useAuth} from '@/hooks/useAuth';
import {FreshBankRegistration} from '@/components/bank/FreshBankRegistration';
import {SignupBankOnboarding} from '@/components/bank/SignupBankOnboarding';
import {Button} from '@/components/ui/button';
import {makeOnboardingTransport,parseOnboardingReply,readApplicant,clearApplicant,onboardingErrorText} from '@/lib/workerBankOnboarding';
import {RegistrationResume} from '@/components/bank/RegistrationResume';
import {makeAuthenticatedBankTransport} from '@/lib/bankVerification';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {ArrowLeft,Phone} from 'lucide-react';
export default function BankOnboarding(){
 useWorkerLanguage();const {user}=useAuth();const navigate=useNavigate();const id=user?.id??'';const client=useQueryClient();const [completionError,setCompletionError]=useState(false);const [finishedAccount,setFinishedAccount]=useState<string|null>(null);const finishing=useRef<string|null>(null);
 const completed=useCallback(async(path:string)=>{try{await refreshOperationalStateAfterRegistration(id,client);finishing.current=id;setFinishedAccount(id);clearApplicant(id);navigate(path,{replace:true});}catch{setCompletionError(true);}},[id,client,navigate]);
 const [recovered,setRecovered]=useState<{accountId:string;details:NonNullable<ReturnType<typeof readApplicant>>}|null>(null);
 const applicant=readApplicant(id)??(recovered?.accountId===id?recovered.details:null);const onboardingApi=useMemo(()=>makeOnboardingTransport(id),[id]);const verificationApi=useMemo(()=>makeAuthenticatedBankTransport(id),[id]);
 const current=useQuery({queryKey:['registration-resume',id],queryFn:async()=>{const state=await readWorkerOperationalState(id);if(finishing.current===id)return parseOnboardingReply({onboarding_state:'registered'});if(state.kind==='confirmed'&&state.state.status==='fresh_registration_required')return parseOnboardingReply({error:'onboarding_not_installed'});return parseOnboardingReply(await onboardingApi.invoke({action:'current'}));},enabled:!!id&&!applicant&&finishedAccount!==id,networkMode:'always',retry:false,gcTime:0,staleTime:0});
 useEffect(()=>{if(current.data?.state==='completed')void completed('/home');},[current.data,completed]);
 useEffect(()=>setRecovered(null),[id]);
 if(finishedAccount===id)return <p role="status">{displayText('Checking...')}</p>;
 if(!applicant) return <BankOnboardingShell>{current.isPending?<p role="status">{displayText('Checking...')}</p>:current.isError||current.data?.error||completionError?<><p role="alert">{displayText(onboardingErrorText(current.data?.error))}</p><Button onClick={()=>void current.refetch()}>{displayText('Try again')}</Button><RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={details=>setRecovered({accountId:id,details})}/></>:<RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={details=>setRecovered({accountId:id,details})}/>}</BankOnboardingShell>;
 return <BankOnboardingShell>{completionError&&<><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><Button onClick={()=>void completed('/account-details?setup=optional')}>{displayText('Try again')}</Button></>}<BankRegistrationChoice key={id} accountId={id} applicant={applicant} onboardingApi={onboardingApi} verificationApi={verificationApi} onCompleted={()=>void completed('/account-details?setup=optional')}/></BankOnboardingShell>;
}
function BankOnboardingShell({children}:{children:React.ReactNode}){
 const navigate=useNavigate();
 return <div className="flex min-h-[100dvh] flex-col bg-background"><header className="mx-auto w-full max-w-md px-5 pt-[max(1rem,env(safe-area-inset-top))]"><div className="flex items-center justify-between"><Button variant="ghost" className="h-12 w-12 rounded-[14px] p-0" aria-label={displayText('Back')} onClick={()=>{const event=new Event('bank-onboarding-back',{cancelable:true});if(window.dispatchEvent(event))navigate(-1);}}><ArrowLeft className="h-6 w-6" aria-hidden/></Button><span className="text-sm font-medium text-muted-foreground">{displayText('Step 2 of 3')}</span></div><div className="mt-2 h-1 rounded-full bg-muted" aria-hidden><div className="h-full w-2/3 rounded-full bg-primary"/></div></header>
 <main className="mx-auto w-full max-w-md flex-1 space-y-3 px-5 py-5">{children}</main><footer className="mx-auto w-full max-w-md px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"><a href="tel:8008180018" className="flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-call-manager text-base font-semibold text-call-manager"><Phone className="h-5 w-5" aria-hidden/>{displayText('Call manager')}</a></footer></div>;
}

function BankRegistrationChoice(props:Parameters<typeof SignupBankOnboarding>[0]){
 const freshSeen=useRef(false);
 const operational=useQuery({queryKey:['registration-eligibility',props.accountId],queryFn:()=>readWorkerOperationalState(props.accountId),retry:false,gcTime:0});
 if(operational.data?.kind==='confirmed'&&operational.data.state.status==='fresh_registration_required')freshSeen.current=true;
 const query=useQuery({queryKey:['registration-service',props.accountId],queryFn:async()=>freshSeen.current?parseOnboardingReply({error:'onboarding_not_installed'}):parseOnboardingReply(await props.onboardingApi.invoke({action:'current'})),enabled:!freshSeen.current&&operational.data?.kind==='confirmed'&&operational.data.state.status==='current',retry:false,gcTime:0});
 if(operational.isPending)return <p role="status">{displayText('Checking...')}</p>;
 if(operational.data?.kind==='confirmed'&&operational.data.state.status==='fresh_registration_required')return <FreshBankRegistration accountId={props.accountId} applicant={props.applicant} onCompleted={props.onCompleted}/>;
 if(operational.isError||operational.data?.kind!=='confirmed'||operational.data.state.status!=='current')return <><p role="alert">{displayText(operational.data?.kind==='confirmed'&&operational.data.state.status==='reauthentication_required'?'Please verify your phone number again.':'Could not check registration eligibility. Please try again.')}</p><Button onClick={()=>void operational.refetch()}>{displayText('Try again')}</Button></>;
 if(query.isPending)return <p role="status">{displayText('Checking...')}</p>;
 if(query.data?.error==='onboarding_not_installed')return <FreshBankRegistration accountId={props.accountId} applicant={props.applicant} onCompleted={props.onCompleted}/>;
 return <SignupBankOnboarding {...props}/>;
}
