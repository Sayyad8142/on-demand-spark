import {useEffect,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,Pencil,RefreshCw} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/hooks/useAuth';
import {useBankDetails} from '@/hooks/useBankDetails';
import {BankDetailsForm} from '@/components/bank/BankDetailsForm';
import {BankSetupOptions} from '@/components/bank/BankSetupOptions';
import {BulkpeWorkerVerification} from '@/components/bank/BulkpeWorkerVerification';
import {submitMyBankDetails,canSubmitBank,failureReasonText,type BankDetails} from '@/lib/bankSelfService';
import {readMyPayoutV2Status} from '@/lib/payoutV2Status';
import {refreshPayoutReads} from '@/lib/payoutRefresh';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {CashfreeNeftPolicyCard} from '@/components/payouts/hybrid/CashfreeNeftPolicyCard';
import {displayRead,DISPLAY_READ_OPTIONS} from '@/lib/displayRead';
/** Masked own-session bank management. Optional BulkPe is release-gated; no payout calls. */
export default function AccountDetails(){
 useWorkerLanguage();const navigate=useNavigate();const {user}=useAuth();const cache=useQueryClient();
 const {bank,loading,unavailable,refetch}=useBankDetails(user?.id,true);const [params]=useSearchParams();const [editing,setEditing]=useState(false);
 const {data:v2,isError:policyUnavailable}=useQuery({queryKey:['payout-v2-status',user?.id??'none'],queryFn:()=>displayRead(()=>readMyPayoutV2Status(),user?.id),enabled:!!user?.id,staleTime:30000,gcTime:300000,...DISPLAY_READ_OPTIONS,refetchOnWindowFocus:true});
 useEffect(()=>{setEditing(false);},[user?.id]);
 useEffect(()=>{if(params.get('edit')==='bank'&&canSubmitBank(bank))setEditing(true);},[params,bank]);
 const open=()=>{if(canSubmitBank(bank))setEditing(true);};
 const saved=async(next:BankDetails|null)=>{setEditing(false);toast.success(displayText('Your bank details have been added. Your eligible pending earnings will be included in the next daily payout.'));if(next)cache.setQueryData(['my-bank-details',user?.id??'none'],next);await refreshPayoutReads(cache);};
 const finalStatus=policyUnavailable?undefined:v2?.finalPolicy?.bank_submission_status;
 const label=finalStatus==='not_added'||bank?.status==='none'?'Not Added':finalStatus==='invalid_details'||bank?.status==='failed'?'Invalid Details':finalStatus==='payout_restricted'?'Payout Restricted':'Details Submitted — Unverified';
 const showForm=!!bank&&canSubmitBank(bank)&&(editing||bank.status==='none');
 return <div className="min-h-screen bg-background pb-24"><header className="sticky top-0 z-10 border-b bg-card"><div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3"><Button variant="ghost" size="icon" className="h-11 w-11" aria-label={displayText('Back')} onClick={()=>navigate(-1)}><ArrowLeft className="h-5 w-5"/></Button><h1 className="text-xl font-bold">{displayText('Bank Account Details')}</h1></div></header>
 <main className="mx-auto max-w-md space-y-4 px-4 py-4">
  {user?.id&&<BulkpeWorkerVerification key={user.id} accountId={user.id}/>}
  {bank&&(unavailable||policyUnavailable)&&<p role="alert">{displayText('Could not refresh. Showing last confirmed information.')}</p>}
  {loading?<p role="status">{displayText('Checking...')}</p>:!bank?<section className="space-y-3"><p role="status">{displayText('We could not check your bank status. Please try again.')}</p><Button variant="outline" className="h-12 w-full" onClick={()=>void refetch()}>{displayText('Try again')}</Button></section>:<>
   {showForm?<BankDetailsForm key={user?.id} submitBank={input=>submitMyBankDetails(input,undefined,user?.id)} initialBank={bank.status==='none'?undefined:bank} onCancel={editing?()=>setEditing(false):undefined} onSubmitted={next=>void saved(next)} onBankChanged={next=>{cache.setQueryData(['my-bank-details',user?.id??'none'],next);void refetch();}}/>:<>
    <section className="space-y-3 rounded-xl border bg-card p-4" data-testid="bank-status"><h2 className="font-semibold">{displayText(label)}</h2>{bank.accountHolderName&&<p>{bank.accountHolderName}</p>}{bank.bankName&&<p>{bank.bankName}</p>}{bank.accountNumberMasked&&<p className="font-medium tracking-wider" data-testid="bank-masked">•••• {bank.accountNumberMasked.slice(-4)}</p>}{bank.ifsc&&<p>{bank.ifsc}</p>}
     {label==='Invalid Details'&&<p role="alert" className="text-sm text-destructive">{displayText(failureReasonText(bank.failureReason))}</p>}
     <p className="text-sm text-muted-foreground">{displayText('Submitting bank details does not verify account ownership or start a payout.')}</p>
    </section>
    <BankSetupOptions disabled={!canSubmitBank(bank)} onSelect={open}/>
    <Button variant="outline" className="min-h-12 h-auto w-full whitespace-normal" disabled={!canSubmitBank(bank)} onClick={open}><Pencil className="mr-2 h-4 w-4 shrink-0"/>{displayText('Edit Bank Account Details')}</Button>
    {!canSubmitBank(bank)&&<p role="status" className="text-sm">{displayText('The payment service currently does not allow changes to this bank account.')}</p>}
   </>}
   <Button variant="ghost" className="h-12 w-full" onClick={()=>void refreshPayoutReads(cache)}><RefreshCw className="mr-2 h-4 w-4"/>{displayText('Refresh bank status')}</Button>
  </>}
  {['required','optional'].includes(params.get('setup')??'')&&<Button variant="outline" className="h-12 w-full" onClick={()=>navigate('/availability?from=signup',{replace:true})}>{displayText(params.get('setup')==='required'?'Skip for Now':'Continue')}</Button>}
  {v2?.finalPolicy&&!policyUnavailable&&!unavailable&&!showForm&&<CashfreeNeftPolicyCard policy={v2.finalPolicy} onAddBank={open}/>}
 </main></div>;
}
