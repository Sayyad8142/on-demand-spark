import {useEffect,useMemo,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {useAuth} from '@/hooks/useAuth';
import {SignupBankOnboarding} from '@/components/bank/SignupBankOnboarding';
import {Button} from '@/components/ui/button';
import {makeOnboardingTransport,parseOnboardingReply,readApplicant,clearApplicant} from '@/lib/workerBankOnboarding';
import {RegistrationResume} from '@/components/bank/RegistrationResume';
import {makeAuthenticatedBankTransport} from '@/lib/bankVerification';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {useTranslation} from 'react-i18next';
export default function BankOnboarding(){
 useWorkerLanguage();const {i18n}=useTranslation();const {user}=useAuth();const navigate=useNavigate();const id=user?.id??'';
 const [recovered,setRecovered]=useState<ReturnType<typeof readApplicant>>(null);
 const applicant=readApplicant(id)??recovered;const onboardingApi=useMemo(()=>makeOnboardingTransport(id),[id]);const verificationApi=useMemo(()=>makeAuthenticatedBankTransport(id),[id]);
 const current=useQuery({queryKey:['registration-resume',id],queryFn:async()=>parseOnboardingReply(await onboardingApi.invoke({action:'current'})),enabled:!!id&&!applicant,networkMode:'always',retry:false,gcTime:0,staleTime:0});
 useEffect(()=>{if(current.data?.state==='completed')navigate('/home',{replace:true});},[current.data,navigate]);
 useEffect(()=>setRecovered(null),[id]);
 if(!applicant) return <div className="mx-auto max-w-md space-y-3 p-4">{current.isPending?<p role="status">{displayText('Checking...')}</p>:current.isError||current.data?.error?<><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><Button onClick={()=>void current.refetch()}>{displayText('Try again')}</Button><RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={setRecovered}/></>:<RegistrationResume key={id} accountId={id} api={onboardingApi} onRecovered={setRecovered}/>}</div>;
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText('Call manager')}</a></div></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4"><SignupBankOnboarding key={id} accountId={id} applicant={applicant} onboardingApi={onboardingApi} verificationApi={verificationApi} onCompleted={()=>{clearApplicant(id);navigate('/account-details?setup=optional',{replace:true});}}/></main></div>;
}