import {useEffect,useMemo,useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {App} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import {launchBankUpiOutcome} from '@/lib/bankUpiLauncher';
import {bulkpeApi,makeBulkpeWorkerApi,bulkpePaymentLink,bulkpeWasOpened,claimBulkpeLaunch,releaseBulkpeLaunch,BulkpeWorkerFlow,BULKPE_PRODUCTION_ENABLED,BULKPE_CONSENT,type BulkpeApi,type BulkpeView} from '@/lib/bulkpeWorker';
import {refreshPayoutReads} from '@/lib/payoutRefresh';

const labels:Record<BulkpeView['state'],string>={not_started:'Bank verification has not started.',creation_unknown:'Verification request is uncertain. Refresh status; do not pay again.',awaiting_payment:'Pay only once from your own bank account. Returning from a UPI app is not payment confirmation.',expired_requires_review:'The internal authorization window has ended. Contact support; do not pay again.',verified_candidate:'Bank details are ready for your confirmation.',confirmed:'Bank details saved after your confirmation.'};
/** Mounted only on registered-worker bank management; signup never imports this panel. */
export function BulkpeWorkerVerification({accountId,api,onChanged}:{accountId:string;api?:BulkpeApi;onChanged?:()=>void}){
 useWorkerLanguage();const cache=useQueryClient();
 // Injected adapters are for isolated synthetic tests. Real transport always stays gated OFF.
 const transport=useMemo(()=>api??makeBulkpeWorkerApi(accountId),[accountId,api]);
 const available=!!api&&api!==bulkpeApi||BULKPE_PRODUCTION_ENABLED;
 const flow=useMemo(()=>new BulkpeWorkerFlow(transport,available,accountId),[accountId,transport,available]);
 const [consent,setConsent]=useState(false),[confirm,setConfirm]=useState(false),[error,setError]=useState(false),[active,setActive]=useState(document.visibilityState==='visible'),[now,setNow]=useState(Date.now());const polls=useRef(0),launched=useRef(false),manualRead=useRef(false),pollScope=useRef(flow),confirmedKey=useRef<string|null>(null),openingLock=useRef(false);
 const query=useQuery({queryKey:['bulkpe-worker',accountId],queryFn:()=>{if(pollScope.current!==flow){pollScope.current=flow;polls.current=0;}const deliberate=manualRead.current;manualRead.current=false;if(!deliberate&&polls.current>=60)return flow.snapshot;polls.current++;return flow.current();},enabled:!!accountId,networkMode:'always',retry:false,gcTime:0,staleTime:0,refetchOnWindowFocus:false,refetchOnReconnect:false,
 refetchInterval:q=>active&&polls.current<60&&['awaiting_payment','creation_unknown'].includes(q.state.data?.state??'')?5000:false,refetchIntervalInBackground:false});
 const v=query.data;
 useEffect(()=>{if(query.data && !query.isError)setError(false);},[query.dataUpdatedAt,query.data,query.isError]);
 useEffect(()=>{if(v?.state!=='confirmed'||!v.request_id||!v.confirmed_at)return;const key=`${accountId}:${v.request_id}:${v.confirmed_at}`;if(confirmedKey.current===key)return;confirmedKey.current=key;void refreshPayoutReads(cache).then(()=>onChanged?.());},[accountId,v,cache,onChanged]);
 const refresh=()=>{manualRead.current=true;setNow(Date.now());setConfirm(false);void query.refetch();};
 useEffect(()=>{const visible=()=>{const a=document.visibilityState==='visible';setActive(a);if(a)refresh();};document.addEventListener('visibilitychange',visible);window.addEventListener('focus',visible);window.addEventListener('online',visible);
  const native=Capacitor.isNativePlatform()?App.addListener('appStateChange',({isActive})=>{setActive(isActive);if(isActive)refresh();}):null;
  return()=>{document.removeEventListener('visibilitychange',visible);window.removeEventListener('focus',visible);window.removeEventListener('online',visible);void native?.then(h=>h.remove());};
 // flow is account-scoped and query.refetch stays stable for it.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[flow]);
 useEffect(()=>{setConsent(false);setConfirm(false);setError(false);launched.current=false;},[flow]);
 useEffect(()=>{setConfirm(false);setNow(Date.now());if(!v?.authorization_ends_at)return;const t=setTimeout(()=>setNow(Date.now()),Math.min(2147483647,Math.max(0,Date.parse(v.authorization_ends_at)-Date.now())));return()=>clearTimeout(t);},[v?.state,v?.request_id,v?.authorization_ends_at]);
 const write=useMutation({networkMode:'always',retry:false,mutationFn:(action:'create'|'confirm')=>action==='create'?flow.create(consent):flow.confirm(confirm),onMutate:()=>setError(false),onSuccess:async(next)=>{if(!next)setError(true);if(next)cache.setQueryData(['bulkpe-worker',accountId],next);},onError:()=>setError(true),onSettled:()=>{setConsent(false);setConfirm(false);void query.refetch();}});
 const [opening,setOpening]=useState(false),[launchError,setLaunchError]=useState<'not_opened'|'unknown'|null>(null);
 useEffect(()=>{if(v?.state==='verified_candidate'||v?.state==='confirmed')setLaunchError(null);},[v?.state]);
 useEffect(()=>{setLaunchError(null);},[flow]);const link=bulkpePaymentLink(v??null,now);const locallyExpired=v?.state==='awaiting_payment'&&!!v.authorization_ends_at&&Date.parse(v.authorization_ends_at)<=now;
 return <section className="space-y-3 rounded-xl border bg-card p-4" data-testid="bulkpe-worker-verification"><h2 className="text-lg font-semibold">{displayText('Verify Bank Account — ₹1')}</h2>
 {!available||!v?.enabled?<p role="status" className="text-sm text-muted-foreground">{displayText('Bank verification is not available yet. Use manual entry or scan your passbook.')}</p>:<>
 <p role="status" className="text-sm">{displayText(labels[locallyExpired?'expired_requires_review':flow.creationAttempted&&v.state==='not_started'?'creation_unknown':v.state])}</p>
 {v.state==='not_started'&&flow.canCreate&&<><p className="text-sm leading-relaxed">{displayText(v.consent_text===BULKPE_CONSENT?BULKPE_CONSENT:'')}</p><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={consent} disabled={write.isPending} onChange={e=>setConsent(e.target.checked)}/><span>{displayText('I agree to pay ₹1 for bank verification.')}</span></label><Button className="min-h-12 h-auto w-full whitespace-normal" disabled={!consent||write.isPending} onClick={()=>write.mutate('create')}>{displayText('Verify Bank Account — ₹1')}</Button></>}
 {link&&!launched.current&&v.request_id&&!bulkpeWasOpened(accountId,v.request_id)&&<Button variant="outline" className="min-h-12 h-auto w-full whitespace-normal" disabled={opening||write.isPending} onClick={async()=>{if(openingLock.current)return;if(!bulkpePaymentLink(v??null)||!v.request_id||!claimBulkpeLaunch(accountId,v.request_id)) {refresh();return;}openingLock.current=true;setOpening(true);setLaunchError(null);launched.current=true;try{const outcome=await launchBankUpiOutcome(link);releaseBulkpeLaunch(accountId,v.request_id,outcome);if(outcome==='not_opened'){launched.current=false;setLaunchError('not_opened');}else if(outcome==='unknown')setLaunchError('unknown');}finally{openingLock.current=false;setOpening(false);refresh();}}}>{displayText('Open your preferred UPI app')}</Button>}
 {(v.state==='awaiting_payment'||v.state==='expired_requires_review')&&<p className="text-sm">{displayText('This is a 15-minute internal authorization window, not provider link expiry. Do not make a second payment.')}</p>}
 {(v.state==='verified_candidate'||v.state==='confirmed')&&<dl className="space-y-2 text-sm" data-testid="bulkpe-masked-bank">{[['Account holder name',v.masked_name],['Account',v.masked_account],['IFSC code',v.masked_ifsc]].map(([k,value])=><div className="flex justify-between gap-3" key={k}><dt>{displayText(k!)}</dt><dd className="break-all font-medium">{value}</dd></div>)}</dl>}
 <dl className="space-y-1 text-sm">{[['Provider charges',v.charge],['GST',v.gst],['Recorded credit amount',v.credit_amount]].map(([k,value])=><div className="flex justify-between gap-3" key={k}><dt>{displayText(String(k))}</dt><dd>{typeof value==='number'?`₹${value}`:displayText('Unknown')}</dd></div>)}</dl>
 {v.state==='verified_candidate'&&v.confirmation_required&&<><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={confirm} disabled={write.isPending} onChange={e=>setConfirm(e.target.checked)}/><span>{displayText('I checked the account suffix and bank code against my own bank account.')}</span></label><Button className="min-h-12 h-auto w-full whitespace-normal" disabled={!confirm||write.isPending} onClick={()=>write.mutate('confirm')}>{displayText('Confirm these bank details')}</Button></>}
 <p className="text-sm text-muted-foreground">{displayText('Provider-required reversals remain provider-owned. No refund is promised here. Bank confirmation does not start a payout.')}</p>
 </>}
 {launchError&&<p role="alert" className="text-sm text-destructive">{displayText(launchError==='not_opened'?'Could not open a UPI app. Check that a UPI app is installed, then try the same link.':'The UPI app may have opened. Refresh this request; do not open another payment.')}</p>}
 {(error||query.isError)&&<p role="alert" className="text-sm text-destructive">{displayText('Could not confirm verification status. Refresh the same request; do not pay again.')}</p>}
 <Button variant="outline" className="min-h-12 h-auto w-full whitespace-normal" disabled={query.isFetching||write.isPending} onClick={refresh}>{displayText('Refresh verification status')}</Button>
 </section>;
}