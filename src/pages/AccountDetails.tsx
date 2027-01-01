import {useCallback,useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,Pencil,RefreshCw,Landmark,Phone,CheckCircle2,Clock,AlertCircle} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/hooks/useAuth';
import {useBankDetails} from '@/hooks/useBankDetails';
import {BankDetailsForm} from '@/components/bank/BankDetailsForm';
import {BulkpeWorkerVerification} from '@/components/bank/BulkpeWorkerVerification';
import {submitMyBankDetails,canSubmitBank,type BankDetails} from '@/lib/bankSelfService';
import type {BulkpeView} from '@/lib/bulkpeWorker';
import {bankVerificationDisplay} from '@/lib/bankVerificationDisplay';
import {refreshPayoutReads} from '@/lib/payoutRefresh';
import {displayText,useWorkerLanguage} from '@/i18n/display';

/** One own-bank card. Ownership is independent of payout readiness. */
export default function AccountDetails(){
 useWorkerLanguage();const navigate=useNavigate();const {user}=useAuth();const cache=useQueryClient();
 const {bank,loading,unavailable,refetch}=useBankDetails(user?.id,true);const [params]=useSearchParams();
 const [editing,setEditing]=useState(false),[verificationOpen,setVerificationOpen]=useState(false),[verificationResult,setVerificationResult]=useState<{accountId:string;view:BulkpeView|null}|null>(null);
 const verification=verificationResult?.accountId===user?.id?verificationResult.view:null;
 const onVerificationView=useCallback((view:BulkpeView|null)=>{if(user?.id)setVerificationResult({accountId:user.id,view});},[user?.id]);
 useEffect(()=>{setEditing(false);setVerificationOpen(false);},[user?.id]);
 useEffect(()=>{if(params.get('edit')==='bank'&&canSubmitBank(bank))setEditing(true);},[params,bank]);
 const open=()=>{if(canSubmitBank(bank))setEditing(true);};
 const saved=async(next:BankDetails|null)=>{setEditing(false);toast.success(displayText('Your bank details have been saved.'));if(next)cache.setQueryData(['my-bank-details',user?.id??'none'],next);await refreshPayoutReads(cache);};
 const showForm=!!bank&&canSubmitBank(bank)&&(editing||bank.status==='none');
 const status=bank?bankVerificationDisplay(bank,verification):null;
 const Icon=status?.state==='verified'?CheckCircle2:status?.state==='failed'?AlertCircle:Clock;
 const color=status?.state==='verified'?'text-call-manager':status?.state==='failed'?'text-destructive':'text-warning';
 return <div className="flex min-h-[100dvh] flex-col bg-background"><header className="border-b bg-background"><div className="mx-auto flex max-w-md items-center gap-3 px-5 py-3"><Button variant="ghost" size="icon" className="h-12 w-12" aria-label={displayText('Back')} onClick={()=>verificationOpen?setVerificationOpen(false):editing?setEditing(false):navigate(-1)}><ArrowLeft className="h-6 w-6"/></Button><h1 className="text-xl font-semibold">{displayText('Bank Account Details')}</h1></div></header>
 <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-5 py-5">
 {unavailable&&<p role="alert" className="text-sm">{displayText('Could not refresh. Showing last confirmed information.')}</p>}
 {loading?<p role="status">{displayText('Checking...')}</p>:!bank?<section className="space-y-3"><p role="status">{displayText('We could not check your bank status. Please try again.')}</p><Button variant="outline" className="h-12 w-full" onClick={()=>void refetch()}>{displayText('Try again')}</Button></section>:showForm?<BankDetailsForm key={user?.id} submitBank={input=>submitMyBankDetails(input,undefined,user?.id)} initialBank={bank.status==='none'?undefined:bank} onCancel={editing?()=>setEditing(false):undefined} onSubmitted={next=>void saved(next)} onBankChanged={next=>{cache.setQueryData(['my-bank-details',user?.id??'none'],next);void refetch();}}/>:<>
 <section className="space-y-4 rounded-[14px] border bg-card p-5" data-testid="bank-status">
 <div className="flex items-center gap-3"><Landmark className="h-9 w-9 text-primary" aria-hidden/><h2 className="text-lg font-semibold">{bank.bankName||displayText('Bank Account')}</h2></div>
 <dl className="space-y-3 text-base">{[['Account Holder Name',bank.accountHolderName],['Account Number',bank.accountNumberMasked?`•••• ${bank.accountNumberMasked.slice(-4)}`:null],['IFSC Code',bank.ifsc]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{displayText(label!)}</dt><dd className="break-words font-medium" data-testid={label==='Account Number'?'bank-masked':undefined}>{value||displayText('Not Added')}</dd></div>)}</dl>
 <div className={`flex items-center gap-2 border-t pt-4 font-semibold ${color}`} role="status"><Icon className="h-7 w-7 shrink-0" aria-hidden/>{displayText(status!.label)}</div>
 <p className="text-sm leading-relaxed">{displayText(status!.message)}</p>
 {status?.payment&&<p className="text-sm">{displayText(status.payment)}</p>}
 </section>
 <Button variant="outline" className="min-h-12 h-auto w-full rounded-[14px] whitespace-normal" disabled={!canSubmitBank(bank)} onClick={open}><Pencil className="mr-2 h-5 w-5 shrink-0"/>{displayText('Edit Bank Details')}</Button>
 {!canSubmitBank(bank)&&<p role="status" className="text-sm">{displayText('Bank changes are not available. Please call manager.')}</p>}
 {verification?.enabled&&verification.state==='not_started'&&verification.can_create&&status?.state!=='verified'&&<Button className="h-12 w-full rounded-[14px]" onClick={()=>setVerificationOpen(true)}>{displayText('Verify Bank Account')}</Button>}
 {verification&&['awaiting_payment','creation_unknown','verified_candidate'].includes(verification.state)&&<Button variant="outline" className="min-h-12 w-full rounded-[14px]" onClick={()=>setVerificationOpen(true)}>{displayText('Check Verification')}</Button>}
 <Button variant="ghost" className="h-12 w-full rounded-[14px]" onClick={()=>{void refreshPayoutReads(cache);void cache.invalidateQueries({queryKey:['bulkpe-worker',user?.id]});}}><RefreshCw className="mr-2 h-5 w-5"/>{displayText('Refresh bank status')}</Button>
 </>}
 {['required','optional'].includes(params.get('setup')??'')&&<Button variant="outline" className="h-12 w-full rounded-[14px]" onClick={()=>navigate('/availability?from=signup',{replace:true})}>{displayText(params.get('setup')==='required'?'Skip for Now':'Continue')}</Button>}
 {/* Always mounted: hiding/reopening must not reset the create latch. */}
 {user?.id&&<div hidden={!verificationOpen||showForm}><BulkpeWorkerVerification key={user.id} accountId={user.id} compact onView={onVerificationView}/></div>}
 </main>
 <footer className="mx-auto w-full max-w-md px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"><Button asChild variant="outline" className="h-12 w-full rounded-[14px] border-call-manager text-call-manager"><a href="tel:8008180018"><Phone className="mr-2 h-5 w-5" aria-hidden/>{displayText('Call Manager')}</a></Button></footer>
 </div>;
}
