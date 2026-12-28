import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import type {CashfreeNeftPolicy} from '@/lib/cashfreeNeftPolicy';
import {formatIstDateTime} from '@/lib/payoutV2Status';
/** Display server-owned balances, completed-booking progression and cycle only. */
export function CashfreeNeftPolicyCard({policy:p,onAddBank}:{policy:CashfreeNeftPolicy;onAddBank:()=>void}){
 useWorkerLanguage();const b=p.balances_inr;
 return <section className="space-y-4" data-testid="cashfree-neft-policy">
  {p.bank_submission_status==='not_added'?<div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4"><p className="font-semibold">{displayText('Add your bank account to receive your earnings.')}</p><Button className="h-12 w-full" onClick={onAddBank}>{displayText('Add Bank Account')}</Button></div>:<div className="space-y-2 rounded-xl border bg-card p-4"><h3 className="font-semibold">{displayText(p.bank_submission_status==='invalid_details'?'Invalid Details':p.bank_submission_status==='payout_restricted'?'Payout Restricted':'Details Submitted — Unverified')}</h3>{p.masked_account_number&&<p>{p.masked_account_number}</p>}{p.bank_submission_status==='submitted_unverified'&&<p className="text-sm">{displayText('Your bank details have been added. Your eligible pending earnings will be included in the next daily payout.')}</p>}<Button variant="outline" className="min-h-11 h-auto whitespace-normal w-full" onClick={onAddBank}>{displayText('Edit Bank Account Details')}</Button></div>}
  {p.active&&p.cohort==='new'&&<div className="space-y-3 rounded-xl border bg-card p-4" data-testid="first-five-policy">
   {p.first_five_completed<5?<><p className="font-semibold">{displayText('{{count}} of 5 instant payout bookings completed.',{count:p.first_five_completed})}</p><div className="flex gap-2" role="progressbar" aria-label={displayText('Completed eligible bookings')} aria-valuenow={p.first_five_completed} aria-valuemin={0} aria-valuemax={5}>{[1,2,3,4,5].map(n=><span key={n} className={`h-2 flex-1 rounded-full ${n<=p.first_five_completed?'bg-primary':'bg-muted'}`}/>)}</div><p className="text-sm text-muted-foreground">{displayText('Your first 5 completed bookings are eligible for immediate payout initiation. After that, payouts are processed daily at 8 PM.')}</p></>:<h3 className="font-semibold">{displayText('Daily payouts at 8 PM.')}</h3>}
   {p.bank_submission_status==='not_added'&&<p className="text-sm">{displayText('Your earnings stay On Hold until you add your bank account.')}</p>}
  </div>}
  <div className="grid grid-cols-2 gap-3" data-testid="non-overlapping-balances">{([
   ['Total unpaid earnings',b.total_unpaid],['On Hold',b.on_hold],['Pending Payout',b.pending_immediate+b.pending_daily],['Processing',b.processing],['Paid',b.paid],['Failed',b.failed_unpaid],['Payout Restricted',b.restricted],
  ] as const).map(([label,value])=><div key={label} className="min-w-0 rounded-xl border bg-card p-3"><p className="text-sm text-muted-foreground">{displayText(label)}</p><p className="break-words text-xl font-bold">₹{value.toLocaleString('en-IN',{maximumFractionDigits:2})}</p></div>)}</div>
  {p.active&&p.next_eligible_payout_cycle&&<p className="text-sm">{displayText('Next daily cycle')}: {formatIstDateTime(p.next_eligible_payout_cycle)} IST</p>}
  <p className="text-xs text-muted-foreground">{displayText('Payout initiation is not a guarantee of bank credit. Paid means confirmed by the payment provider.')}</p>
  {!p.active&&<p role="status" className="text-sm">{displayText('Payouts are not being sent yet. Your earnings are safe.')}</p>}
 </section>;
}
