import {useEffect,useMemo,useState} from 'react';
import {SignupBankSetup} from '@/components/bank/SignupBankSetup';
import {BankDetailsForm} from '@/components/bank/BankDetailsForm';
import {BankVerificationReadiness} from '@/components/bank/BankVerificationPanel';
import {Button} from '@/components/ui/button';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import i18n from '@/i18n/config';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {makeBankReviewTransport,REVIEW_ACCOUNT,reviewScenarios,type ReviewScenario} from '@/lib/bankVerificationReview';
import type {VerificationSession} from '@/lib/bankVerification';
export default function BankVerificationReview(){
 useWorkerLanguage();
 const [scenario,setScenario]=useState<ReviewScenario>('pending');const [revision,setRevision]=useState(0);
 const [step,setStep]=useState(2);const [approved,setApproved]=useState<VerificationSession|null>(null);
 const transport=useMemo(()=>makeBankReviewTransport(scenario),[scenario,revision]);
 useEffect(()=>{sessionStorage.removeItem(`bank-verification-attempt:${REVIEW_ACCOUNT}`);setApproved(null);setStep(2);},[scenario,revision]);
 const demoForm=(mode:'scan'|'manual')=><BankDetailsForm setupMode={mode} submitBank={async()=>({ok:true,outcome:'submitted',bank:null})} onSubmitted={()=>setStep(3)}/>;
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><p className="text-[10px] font-semibold tracking-widest text-primary">OFFLINE REVIEW · SIMULATED</p><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button type="button" key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText("Call manager")}</a></div><details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Review controls</summary><Select value={scenario} onValueChange={v=>{setScenario(v as ReviewScenario);setRevision(v=>v+1);}}><SelectTrigger aria-label="Review scenario"><SelectValue/></SelectTrigger><SelectContent>{reviewScenarios.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></details></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4">

 {step===2 ? <><p className="text-right text-xs text-muted-foreground">{displayText('Step 2 of 3')}</p>
 {!approved && <ReviewChoices key={`${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} transport={transport} onLater={()=>setStep(3)} onApproved={setApproved} demoForm={demoForm}/>}
 {approved && <section className="space-y-2 rounded-xl border p-4" data-testid="approved-signup-bank"><h3 className="font-semibold">{displayText('Approved bank details')}</h3>{[approved.holder,approved.bank,approved.masked,approved.ifsc].map((v,index)=><p key={index}>{v}</p>)}<Button type="button" onClick={()=>setStep(3)}>{displayText('Continue')}</Button></section>}
 </> : <><h2 className="text-xl font-semibold">{displayText('Step 3: Confirm & Send OTP')}</h2><p>{displayText('Simulation only — no money is charged and no bank account is changed.')}</p>{approved && <p>{approved.holder} · {approved.masked}</p>}<Button type="button" onClick={()=>setStep(4)}>{displayText('Send OTP')}</Button><Button type="button" variant="outline" onClick={()=>setRevision(v=>v+1)}>{displayText('Back')}</Button>{step===4 && <p role="status">{displayText('Simulated registration complete')}</p>}</>}
 <details className="pt-3 text-xs text-muted-foreground"><summary>Review payout readiness</summary><BankVerificationReadiness key={`readiness:${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} transport={transport}/></details>
 </main></div>;
}
function ReviewChoices({demoForm,...props}:Omit<React.ComponentProps<typeof SignupBankSetup>,'scan'|'fields'> & {demoForm:(mode:'scan'|'manual')=>React.ReactNode}){
 const [mode,setMode]=useState<'upi'|'scan'|'manual'|null>(null);
 return <SignupBankSetup {...props} simulated onMode={setMode} scan={null} fields={mode==='scan'||mode==='manual'?demoForm(mode):null}/>;
}
