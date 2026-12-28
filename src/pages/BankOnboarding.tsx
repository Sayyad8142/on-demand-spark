import {useMemo} from 'react';
import {useNavigate} from 'react-router-dom';
import {useAuth} from '@/hooks/useAuth';
import {SignupBankOnboarding} from '@/components/bank/SignupBankOnboarding';
import {Button} from '@/components/ui/button';
import {makeOnboardingTransport,readApplicant,clearApplicant} from '@/lib/workerBankOnboarding';
import {makeAuthenticatedBankTransport,bankOnboardingEnabled,bankVerificationStagingEnabled,manualBankReleaseEnabled,cashfreeSandboxEnabled} from '@/lib/bankVerification';
import {makeUpiPennyDropTransport} from '@/lib/upiPennyDrop';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {useTranslation} from 'react-i18next';
export default function BankOnboarding(){
 useWorkerLanguage();const {i18n}=useTranslation();const {user}=useAuth();const navigate=useNavigate();const id=user?.id??'';
 const applicant=readApplicant(id);const onboardingApi=useMemo(()=>makeOnboardingTransport(id),[id]);const verificationApi=useMemo(()=>makeAuthenticatedBankTransport(id),[id]);const upiPennyDropApi=useMemo(()=>makeUpiPennyDropTransport(id),[id]);
 if(!bankOnboardingEnabled() || !applicant) return <div className="mx-auto max-w-md space-y-3 p-4"><p>{displayText('Please verify your phone number again.')}</p><Button onClick={()=>navigate('/auth')}>{displayText('Back')}</Button></div>;
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText('Call manager')}</a></div></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4"><SignupBankOnboarding key={id} accountId={id} applicant={applicant} onboardingApi={onboardingApi} verificationApi={verificationApi} upiPennyDropApi={upiPennyDropApi} intentOption={cashfreeSandboxEnabled() || (bankVerificationStagingEnabled() && !manualBankReleaseEnabled())} onCompleted={()=>{clearApplicant(id);navigate('/availability?from=signup',{replace:true});}}/></main></div>;
}