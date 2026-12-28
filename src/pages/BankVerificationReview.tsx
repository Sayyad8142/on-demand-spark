import {useEffect,useMemo,useState} from 'react';
import {SignupBankOnboarding} from '@/components/bank/SignupBankOnboarding';
import {BankVerificationReadiness} from '@/components/bank/BankVerificationPanel';
import {Button} from '@/components/ui/button';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {parsePassbookText} from '@/lib/passbookText';
import i18n from '@/i18n/config';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {makeOnboardingReviewTransport,makeBankReviewTransport,makeUpiPennyDropReviewTransport,REVIEW_ACCOUNT,reviewScenarios,type ReviewScenario} from '@/lib/bankVerificationReview';

export default function BankVerificationReview(){
 useWorkerLanguage();
 const [scenario,setScenario]=useState<ReviewScenario>('pending');const [revision,setRevision]=useState(0);
 const transport=useMemo(()=>makeBankReviewTransport(scenario,[],true),[scenario,revision]);
 const onboardingApi=useMemo(()=>makeOnboardingReviewTransport([],scenario),[scenario,revision]);
 const upiPennyDropApi=useMemo(()=>scenario.startsWith('upd_')?makeUpiPennyDropReviewTransport(scenario):undefined,[scenario,revision]);
 useEffect(()=>{sessionStorage.removeItem(`bank-verification-attempt:${REVIEW_ACCOUNT}`);sessionStorage.removeItem(`upi-penny-drop-request:${REVIEW_ACCOUNT}`);},[scenario,revision]);
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><p className="text-[10px] font-semibold tracking-widest text-primary">OFFLINE REVIEW · SIMULATED</p><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button type="button" key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText("Call manager")}</a></div><details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Review controls</summary><Select value={scenario} onValueChange={v=>{setScenario(v as ReviewScenario);setRevision(v=>v+1);}}><SelectTrigger aria-label="Review scenario"><SelectValue/></SelectTrigger><SelectContent>{reviewScenarios.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></details></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4">

 <SignupBankOnboarding key={`${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} applicant={{fullName:'Synthetic Worker',services:['maid'],community:'synthetic-community'}} onboardingApi={onboardingApi} verificationApi={transport} upiPennyDropApi={upiPennyDropApi} simulated scanDocument={async()=>({...parsePassbookText('Name: Synthetic Worker\nAccount No: 001234567890\nIFSC: TEST0000001\nBank Name: Synthetic Bank\nBranch Name: Synthetic Branch'),confidence:{account:'high',holder:'high',ifsc:'high',bankName:'high'}})} onCompleted={()=>{}}/>
 <p role="note" className="text-xs text-muted-foreground">Review scans fill fictional sample details; no document is uploaded or bank verified.</p>
 <details className="pt-3 text-xs text-muted-foreground"><summary>Review payout readiness</summary><BankVerificationReadiness key={`readiness:${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} transport={transport}/></details>
 </main></div>;
}
