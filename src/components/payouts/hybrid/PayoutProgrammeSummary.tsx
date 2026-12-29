import {useQuery} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {useWorkerEarnedTotals} from '@/hooks/useWorkerEarnedTotals';
import {Button} from '@/components/ui/button';
import {createHybridPayoutClient,type HybridPayoutClient} from '@/lib/hybridPayoutApi';
import {readMyPayoutV2Status} from '@/lib/payoutV2Status';
import {CashfreeNeftPolicyCard} from './CashfreeNeftPolicyCard';
import {PendingEarningsCard} from './HybridPayoutCards';
import {refreshPayoutReads} from '@/lib/payoutRefresh';
import {useQueryClient} from '@tanstack/react-query';
import {displayRead,DISPLAY_READ_OPTIONS} from '@/lib/displayRead';
const liveClient=createHybridPayoutClient(undefined,true);
/** Existing own-worker RPCs; no allocation, transfer or frontend policy engine. */
export function PayoutProgrammeSummary({accountId,client=liveClient}:{accountId:string;client?:HybridPayoutClient}){
 useWorkerLanguage();const navigate=useNavigate();const cache=useQueryClient();const earned=useWorkerEarnedTotals(accountId);
 const summary=useQuery({queryKey:['payout-programme-summary',accountId],queryFn:()=>displayRead(()=>client.getSummary(),accountId),staleTime:30000,gcTime:300000,...DISPLAY_READ_OPTIONS,refetchOnWindowFocus:true});
 const v2=useQuery({queryKey:['payout-v2-status',accountId],queryFn:()=>displayRead(()=>readMyPayoutV2Status(),accountId),staleTime:30000,gcTime:300000,...DISPLAY_READ_OPTIONS,refetchOnWindowFocus:true});
 const periods=earned.data&&<div className="grid grid-cols-2 gap-3" data-testid="earned-periods" data-ledger-revision={earned.data.ledgerRevision}>{([
  ["Today's Earnings",earned.data.today],['This week',earned.data.week],['This month',earned.data.month],['Total earnings',earned.data.total],
 ] as const).filter(([,value])=>value!=null).map(([label,value])=><div key={label} className="min-w-0 rounded-xl border bg-card p-3"><p className="text-sm text-muted-foreground">{displayText(label)}</p><p className="break-words text-xl font-bold" data-testid={label==='Total earnings'?'earned-total':undefined}>₹{value}</p></div>)}</div>;
 const s=summary.data;const status=v2.data;const add=()=>navigate('/account-details?edit=bank');
 const unavailable=earned.isError||v2.isError||summary.isError;
 return <section className="space-y-4" data-testid="payout-programme-summary">{periods}
  {unavailable&&<p role="alert">{displayText('Could not refresh. Showing last confirmed information.')}</p>}
  {status?.finalPolicy&&!v2.isError?<CashfreeNeftPolicyCard policy={status.finalPolicy} onAddBank={add}/>:<>
   {(status||s)?<>
    <div className="space-y-3 rounded-xl border bg-card p-4"><p className="text-sm">{displayText('Your payout plan will appear when Didi Now confirms the updated policy.')}</p><Button variant="outline" className="min-h-12 h-auto w-full whitespace-normal" onClick={add}>{displayText('Add Bank Account')}</Button></div>
    {s&&<PendingEarningsCard today={earned.isError?s.today.earnedInr:earned.data?.today??s.today.earnedInr} awaiting={status?.totals.pending??s.pendingEarningsInr??s.totalsInr.awaiting_payout} processing={status?.totals.processing??s.totalsInr.processing} paid={status?.totals.paid??s.totalsInr.paid}/>}
    {status&&<div className="space-y-1 text-sm" data-testid="balance-subsets"><p>{displayText('Held earnings')}: ₹{status.totals.held}</p><p>{displayText('Failed transfers')}: ₹{status.totals.failed}</p><p className="text-xs text-muted-foreground">{displayText('Held earnings and failed transfers are included in pending earnings. Do not add these amounts together.')}</p></div>}
   </>:summary.isPending||v2.isPending?<p role="status">{displayText('Loading...')}</p>:<p role="alert">{displayText("Couldn't load your payouts. Please try again.")}</p>}
  </>}
  <Button variant="ghost" className="min-h-11 w-full" disabled={summary.isFetching||v2.isFetching} onClick={()=>void refreshPayoutReads(cache)}>{displayText('Refresh')}</Button>
 </section>;
}
