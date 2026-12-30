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
import {useTranslation} from 'react-i18next';
export default function BankOnboarding(){
 useWorkerLanguage();const {i18n}=useTranslation();const {user}=useAuth();const navigate=useNavigate();const id=user?.id??'';const client=useQueryClient();const [completionError,setCompletionError]=useState(false);const [finishedAccount,setFinishedAccount]=useState<string|null>(null);const finishing=useRef<string|null>(null);
 const completed=useCallback(async(path:string)=>{try{await refreshOperationalStateAfterRegistration(id,client);finishing.current=id;setFinishedAccount(id);clearApplicant(id);navigate(path,{replace:true});}catch{setCompletionError(true);}},[id,client,navigate]);
 const [recovered,setRecovered]=useState<{accountId:string;details:NonNullable<ReturnType<typeof readApplicant>>}|null>(null);
 const applicant=readApplicant(id)??(recovered?.accountId===id?recovered.details:null);const onboardingApi=useMemo(()=>makeOnboardingTransport(id),[id]);const verificationApi=useMemo(()=>makeAuthenticatedBankTransport(id),[id]);
 const current=useQuery({queryKey:['registration-resume',id],queryFn:async()=>{const state=await readWorkerOperationalState(id);if(finishing.current===id)return parseOnboardingReply({onboarding_state:'registered'});if(state.kind==='confirmed'&&state.state.status==='fresh_registration_required')return parseOnboardingReply({error:'onboarding_not_installed'});return parseOnboardingReply(await onboardingApi.invoke({action:'current'}));},enabled:!!id&&!applicant&&finishedAccount!==id,networkMode:'always',retry:false,gcTime:0,staleTime:0});
 useEffect(()=>{if(current.data?.state==='completed')void completed('/home');},[current.data,completed]);
 useEffect(()=>setRecovered(null),[id]);
 if(finishedAccount===id)return <p role="status">{displayText('Checking...')}</p>;
 if(!applicant) return <div className="mx-auto max-w-md space-y-3 p-4">{current.isPending?<p role="status">{displayText('Checking...')}</p>:current.isError||current.data?.error||completionError?<><p role="alert">{displayText(onboardingErrorText(current.data?.error))}</p><Button onClick={()=>void current.refetch()}>{displayText('Try again')}</Button><RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={details=>setRecovered({accountId:id,details})}/></>:<RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={details=>setRecovered({accountId:id,details})}/>}</div>;
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText('Call manager')}</a></div></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4">{completionError&&<><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><Button onClick={()=>void completed('/account-details?setup=optional')}>{displayText('Try again')}</Button></>}<BankRegistrationChoice key={id} accountId={id} applicant={applicant} onboardingApi={onboardingApi} verificationApi={verificationApi} onCompleted={()=>void completed('/account-details?setup=optional')}/></main></div>;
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
