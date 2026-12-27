import {useEffect,useMemo,useState} from 'react';
import {BankSetupOptions} from '@/components/bank/BankSetupOptions';
import {BankDetailsForm} from '@/components/bank/BankDetailsForm';
import {BankVerificationReadiness} from '@/components/bank/BankVerificationPanel';
import {Button} from '@/components/ui/button';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import i18n from '@/i18n/config';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {makeBankReviewTransport,REVIEW_ACCOUNT,reviewScenarios,type ReviewScenario} from '@/lib/bankVerificationReview';
export default function BankVerificationReview(){
 useWorkerLanguage();const [scenario,setScenario]=useState<ReviewScenario>('pending');const [revision,setRevision]=useState(0);const [manual,setManual]=useState(false);const [saved,setSaved]=useState(false);
 const transport=useMemo(()=>makeBankReviewTransport(scenario),[scenario,revision]);
 useEffect(()=>{sessionStorage.removeItem(`bank-verification-attempt:${REVIEW_ACCOUNT}`);setSaved(false);},[scenario,revision]);
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-3 px-5 py-4"><h1 className="text-xl font-semibold">Didi Now Partner</h1><p className="text-xs text-muted-foreground">OFFLINE REVIEW · 10.0.17 / 117 · Synthetic accounts only · No real payments</p><div className="flex gap-2">{['en','hi','te'].map(lang=><Button type="button" key={lang} variant={i18n.language===lang?'default':'outline'} onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}</div><Select value={scenario} onValueChange={v=>{setScenario(v as ReviewScenario);setRevision(v=>v+1);}}><SelectTrigger aria-label="Review scenario"><SelectValue/></SelectTrigger><SelectContent>{reviewScenarios.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div></header>
 <main className="mx-auto max-w-md space-y-5 px-5 py-5"><div><h2 className="text-2xl font-semibold">{displayText('Receive your earnings')}</h2><p className="mt-2 text-sm text-muted-foreground">{displayText('Add your bank account to receive payments directly.')}</p></div>
 <BankSetupOptions key={`${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} transport={transport} onSelect={mode=>{setManual(mode!=='upi');setSaved(false);}}/>
 {manual && <BankDetailsForm submitBank={async()=>({ok:true,outcome:'submitted',bank:null})} onSubmitted={()=>setSaved(true)}/>}
 {saved && <p role="status">{displayText('Bank details saved.')} · Synthetic only</p>}
 <BankVerificationReadiness key={`readiness:${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} transport={transport}/>
 </main></div>;
}
