import {useEffect,useMemo,useState} from 'react';
import {BulkpeWorkerVerification} from '@/components/bank/BulkpeWorkerVerification';
import {makeBulkpeWorkerReview} from '@/lib/bulkpeWorkerReview';
import {CashfreeNeftPolicyCard} from '@/components/payouts/hybrid/CashfreeNeftPolicyCard';
import {parseCashfreeNeftPolicy} from '@/lib/cashfreeNeftPolicy';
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
 const bulkpeReview=new URLSearchParams(location.search).get('bulkpe-review')==='1';
 const bulkpeApi=useMemo(()=>makeBulkpeWorkerReview(new URLSearchParams(location.search).get('bulkpe-state')??'not_started'),[]);
 const [scenario,setScenario]=useState<ReviewScenario>('pending');const [revision,setRevision]=useState(0);
 const transport=useMemo(()=>makeBankReviewTransport(scenario,[],true),[scenario,revision]);
 const onboardingApi=useMemo(()=>makeOnboardingReviewTransport([],scenario),[scenario,revision]);
 const upiPennyDropApi=useMemo(()=>scenario.startsWith('upd_')?makeUpiPennyDropReviewTransport(scenario):undefined,[scenario,revision]);
 useEffect(()=>{sessionStorage.removeItem(`bank-verification-attempt:${REVIEW_ACCOUNT}`);sessionStorage.removeItem(`upi-penny-drop-request:${REVIEW_ACCOUNT}`);},[scenario,revision]);
 return <div className="min-h-screen bg-background pb-12"><header className="border-b bg-card"><div className="mx-auto max-w-md space-y-2 px-4 py-3"><h1 className="text-xl font-semibold">Didi Now Partner</h1><p className="text-[10px] font-semibold tracking-widest text-primary">OFFLINE REVIEW · SIMULATED</p><div className="flex items-center gap-1">{['en','hi','te'].map(lang=><Button type="button" key={lang} variant={i18n.language===lang?'default':'outline'} className="h-8 rounded-full px-3 text-xs" onClick={()=>void i18n.changeLanguage(lang)}>{({en:'English',hi:'हिन्दी',te:'తెలుగు'} as Record<string,string>)[lang]}</Button>)}<a href="tel:8008180018" className="ml-auto text-xs font-medium text-primary">{displayText("Call manager")}</a></div><details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Review controls</summary><Select value={scenario} onValueChange={v=>{setScenario(v as ReviewScenario);setRevision(v=>v+1);}}><SelectTrigger aria-label="Review scenario"><SelectValue/></SelectTrigger><SelectContent>{reviewScenarios.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></details></div></header>
 <main className="mx-auto max-w-md space-y-3 px-4 py-4">
 {bulkpeReview?<><p role="note" className="text-sm">Synthetic registered-worker review · no payment or network</p><BulkpeWorkerVerification accountId={REVIEW_ACCOUNT} api={bulkpeApi}/></>:<>
 <SignupBankOnboarding key={`${scenario}:${revision}`} accountId={REVIEW_ACCOUNT} applicant={{fullName:'Synthetic Worker',services:['maid'],community:'synthetic-community'}} onboardingApi={onboardingApi} verificationApi={transport} upiPennyDropApi={upiPennyDropApi} simulated readBankPolicy={async()=>({bankRequired:false})} completeSkippedDraft={async()=>({state:'completed',workerId:REVIEW_ACCOUNT,error:null})} scanDocument={async()=>({...parsePassbookText('Name: Synthetic Worker\nAccount No: 001234567890\nIFSC: TEST0000001\nBank Name: Synthetic Bank\nBranch Name: Synthetic Branch'),confidence:{account:'high',holder:'high',ifsc:'high',bankName:'high'}})} onCompleted={()=>{}}/>
 <p role="note" className="text-xs text-muted-foreground">Review scans fill fictional sample details; no document is uploaded or bank verified.</p>
 <CashfreeNeftPolicyCard policy={parseCashfreeNeftPolicy({contract_version:1,generated_at:'2026-12-28T22:10:00Z',policy:{identifier:'cashfree_neft_first5_daily_v1',version:1,activated_at:'2026-12-28T22:10:00Z',issuance_enabled:true,provider:'cashfree',transfer_method:'neft',immediate_booking_limit:5,daily_time_ist:'20:00:00',bank_optional:true,razorpayx_enabled:false,upi_enabled:false,penny_drop_enabled:false,reverse_penny_drop_enabled:false,fallback_enabled:false},worker:{worker_id:REVIEW_ACCOUNT,worker_name:'Synthetic Worker',registration_completed_at:'2026-12-28T22:10:00Z',cohort:'new',policy_version:1,lifetime_completed_count:3,first_five_completed:3,remaining_first_five:2,current_classification:'immediate',next_booking_classification:'immediate',bank_status:'not_added',masked_account_number:null,execution_ready:false,restriction_reason:'bank_missing',balances:{on_hold:300,pending_immediate:0,pending_daily:0,processing:0,failed_unpaid:0,restricted:0,paid:0,total_unpaid:300},next_cycle_at:null,last_confirmed_payout_at:null,provider_reference:null,utr:null}})!} onAddBank={()=>{}}/>

 </>}
 </main></div>;
}
