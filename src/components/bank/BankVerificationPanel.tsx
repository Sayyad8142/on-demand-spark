import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { displayText, useWorkerLanguage, displayLocale } from '@/i18n/display';
import { BANK_CONSENT_TEXT, BankVerificationFlow, canConfirmVerification, canRetryVerification, unavailableVerification, VERIFICATION_STATE_TEXT, verificationErrorText, makeAuthenticatedBankTransport, bankVerificationStagingEnabled, parsePayoutReadiness, boundedBankRead, readinessReasonText, type BankVerificationTransport, type PayoutReadiness } from '@/lib/bankVerification';
import { refreshPayoutReads } from '@/lib/payoutRefresh';

export function BankVerificationPanel({ accountId, transport, onChanged, onUnavailable, simulated = false, onApproved }: { accountId: string; transport?: BankVerificationTransport; onChanged?: () => void; onUnavailable?: () => void; simulated?: boolean; onApproved?: (bank: import('@/lib/bankVerification').VerificationSession) => void }) {
 useWorkerLanguage();
 const api = useMemo(() => transport ?? makeAuthenticatedBankTransport(accountId), [transport, accountId]);
 const flow = useMemo(() => new BankVerificationFlow(accountId, api, typeof sessionStorage === 'undefined' ? undefined : sessionStorage), [accountId,api]);
 const view = useSyncExternalStore(flow.subscribe, flow.snapshot);
 const [consent, setConsent] = useState(false); const [intended, setIntended] = useState(false);
 const [simulatedApp, setSimulatedApp] = useState<string|null>(null);
 const client = useQueryClient();
 useQuery({ queryKey: ['bank-verification-session',accountId,api], queryFn: async () => { await flow.recover(); return true; }, gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
 const write = useMutation({ mutationFn: async (action: 'create'|'retry'|'confirm') => { if (action === 'confirm') await flow.confirm(intended); else await flow.start(consent,action === 'retry'); }, onSettled: async () => { setIntended(false); setConsent(false); await refreshPayoutReads(client); onChanged?.(); } });
 useEffect(() => { const refresh = () => { setIntended(false); void flow.check(); void refreshPayoutReads(client); }; const visible = () => { if (document.visibilityState === 'visible') refresh(); }; window.addEventListener('focus',refresh); window.addEventListener('online',refresh); document.addEventListener('visibilitychange',visible);
  const native = Capacitor.isNativePlatform() ? NativeApp.addListener('appStateChange',({isActive}) => { if (isActive) refresh(); }) : null;
  return () => { window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh); document.removeEventListener('visibilitychange',visible); void native?.then(h => h.remove()); flow.dispose(); };
 },[flow,client]);
 useEffect(() => { setIntended(false); },[view.session?.id,view.session?.state]);
 useEffect(() => { if (view.session?.state === 'applied') onApproved?.(view.session); },[view.session,onApproved]);
 useEffect(() => { if (unavailableVerification(view.error)) onUnavailable?.(); },[view.error,onUnavailable]);
 const [intentElapsed, setIntentElapsed] = useState(false);
 useEffect(() => { const expiry = view.session?.expiresAt ? Date.parse(view.session.expiresAt) : NaN; setIntentElapsed(!Number.isFinite(expiry) || expiry <= Date.now()); if (!Number.isFinite(expiry)) return; const timer = setTimeout(() => setIntentElapsed(true), Math.min(2147483647,Math.max(0,expiry-Date.now()))); return () => clearTimeout(timer); },[view.session?.expiresAt,view.session?.id]);
 const s = view.session; const disabled = unavailableVerification(view.error); const canStart = !s && view.recovered && !view.uncertain && !disabled;
 const retry = canRetryVerification(s) && !disabled && !view.uncertain && view.error !== "retry_not_safe" && view.error !== "verification_in_progress";
 return <section className="space-y-3 rounded-xl border p-4" data-testid="bank-verification-panel" aria-label={displayText('Verify Bank Account Using UPI — Recommended')}>
  <h3 className="text-base font-semibold">{displayText('Verify Bank Account Using UPI — Recommended')}</h3>
  {simulated && <p role="note" className="rounded-lg bg-muted p-3 text-sm font-medium">{displayText('Simulation only — no money is charged and no bank account is changed.')}</p>}
  {(canStart || retry) && <>
   <label className="flex items-start gap-3 text-sm leading-relaxed"><Checkbox checked={consent} onCheckedChange={v => setConsent(v === true)} disabled={view.busy} aria-label={displayText(BANK_CONSENT_TEXT)} className="mt-1 shrink-0" /><span>{displayText(BANK_CONSENT_TEXT)}</span></label>
   <Button type="button" className="w-full min-h-11 h-auto whitespace-normal" disabled={!consent || view.busy || write.isPending} onClick={() => write.mutate(retry ? 'retry' : 'create')}>{displayText(retry ? 'Start another verification' : 'Verify with ₹1')}</Button>
  </>}
  {view.busy && <p role="status" className="text-sm">{displayText('Checking...')}</p>}
  {view.uncertain && <p role="status" className="text-sm">{displayText('Payment outcome unknown. Check the same session; do not pay again.')}</p>}
  {view.error && <p role="status" className="text-sm text-muted-foreground">{displayText(verificationErrorText(view.error))}</p>}
  {s && <>
   <p role="status" className="text-sm font-medium">{displayText(VERIFICATION_STATE_TEXT[s.state])}</p>
   {s.masked && <dl className="space-y-2 text-sm" data-testid="verification-bank">
    {[[displayText('Account holder name'),s.holder],[displayText('Bank name'),s.bank],[displayText('Account'),s.masked],[displayText('IFSC code'),s.ifsc]].filter(([,v]) => !!v).map(([k,v]) => <div className="flex justify-between gap-3" key={k}><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium break-words">{v}</dd></div>)}
   </dl>}
   <p className="text-xs text-muted-foreground">{displayText(s.refund === 'confirmed_refunded' ? 'Refund confirmed by server evidence' : s.refund === 'confirmed_no_payment' ? 'No payment confirmed by server evidence' : 'Refund status unknown')}</p>
   {!intentElapsed && Object.keys(s.links).length > 0 && <div className="flex flex-wrap gap-2">{Object.entries(s.links).map(([key,url]) => <Button type="button" variant="outline" disabled={view.busy} key={key} onClick={() => { setIntended(false); window.location.assign(url!); }}>{({phonepe_url:'PhonePe',gpay_url:'Google Pay',paytm_url:'Paytm',bhim_url:'BHIM'} as Record<string,string>)[key] ?? displayText('Other UPI apps')}</Button>)}</div>}
   {!intentElapsed && s.qr && <img src={s.qr} alt={displayText('UPI verification QR code')} className="mx-auto h-48 w-48 object-contain" />}
   {s.state === 'pending' && <p className="text-xs text-muted-foreground">{displayText('Returning from a UPI app does not confirm verification. Check status.')}</p>}
   {simulated && s.state === 'pending' && <div className="space-y-3">
    <p className="text-sm">{displayText('Choose a simulated UPI app')}</p>
    <div className="grid grid-cols-2 gap-2">{['PhonePe','Google Pay','Paytm','BHIM',displayText('Other UPI apps')].map(app=><Button key={app} type="button" variant="outline" disabled={view.busy} onClick={()=>setSimulatedApp(app)}>{app}</Button>)}</div>
    {simulatedApp && <div className="space-y-2 rounded-lg bg-muted p-3" data-testid="simulated-upi-app"><p className="font-medium">{simulatedApp} · ₹1 · {displayText('Simulated payment')}</p><p className="text-xs">{displayText('Simulation only — no money is charged and no bank account is changed.')}</p><Button type="button" disabled={view.busy} onClick={()=>{setSimulatedApp(null);void flow.check();}}>{displayText('Complete simulated payment and return')}</Button></div>}
   </div>}
   {canConfirmVerification(s) && <>
    <label className="flex items-start gap-3 text-sm"><Checkbox checked={intended} disabled={view.busy} onCheckedChange={v => setIntended(v === true)} aria-label={displayText('I confirm this is the bank account I intend to use.')} /><span>{displayText('I confirm this is the bank account I intend to use.')}</span></label>
    <Button type="button" className="w-full min-h-11 h-auto" disabled={!intended || view.busy || write.isPending} onClick={() => write.mutate('confirm')}>{displayText('Confirm bank account')}</Button>
   </>}
  </>}
  <Button type="button" variant="outline" className="w-full min-h-11" disabled={view.busy} onClick={() => { setIntended(false); void flow.check(); void refreshPayoutReads(client); }}>{displayText('Check status')}</Button>
 </section>;
}
export function BankVerificationReadiness({ accountId, transport, onRead }: { accountId: string; transport?: BankVerificationTransport; onRead?: (r:PayoutReadiness|null) => void }) {
 useWorkerLanguage();
 const api = useMemo(() => transport ?? makeAuthenticatedBankTransport(accountId),[transport,accountId]);
 const enabled = !!transport || bankVerificationStagingEnabled();
 const query = useQuery({queryKey:['bank-verification-readiness',accountId,api],queryFn:async () => { try { return parsePayoutReadiness(await boundedBankRead(api.readiness())); } catch { return null; } },enabled,staleTime:0,gcTime:0,retry:false,refetchOnMount:'always',refetchOnWindowFocus:true,refetchOnReconnect:true});
 useEffect(() => { onRead?.(query.data ?? null); },[query.data,onRead]);
 useEffect(() => { if (!enabled || !Capacitor.isNativePlatform()) return; const handle = NativeApp.addListener('appStateChange',({isActive}) => {if(isActive) void query.refetch();}); return () => {void handle.then(h => h.remove());}; },[enabled,query.refetch]);
 if (!enabled) return null;
 const r=query.data;
 return <section className="space-y-2 rounded-xl border p-4 text-sm" data-testid="bank-verification-readiness"><h2 className="font-semibold">{displayText('Payout readiness')}</h2>
  {!r ? <p role="status">{displayText('Could not check payout readiness. Your work is not blocked.')}</p> : <>
   <p className="font-medium">{displayText(r.ready ? 'Ready for eligible bank payouts' : 'Earnings held — you can continue working')}</p>
   <p>{displayText('Held earnings')}: <strong>{new Intl.NumberFormat(displayLocale(),{style:'currency',currency:'INR'}).format(r.heldPaise/100)}</strong></p>
   {!r.ready && <p>{displayText('Your earnings are safe in your Didi Now account. Complete your bank verification to receive eligible payouts. You can continue working.')}</p>}
   <p>{displayText('Verification status')}: {displayText(r.verification === 'verified' ? 'Verified' : r.verification === 'blocked' ? 'Blocked' : 'Bank verification pending')}</p>
   <p>{displayText('Beneficiary status')}: {displayText(r.beneficiary === 'ready' ? 'Ready' : 'Beneficiary registration pending')}</p>
   <p>{displayText(r.bankRegistration === 'active' ? 'Bank registration active' : 'Bank registration pending')}</p>
   {r.reasons.length > 0 && <ul className="list-disc pl-5">{[...new Set(r.reasons.map(readinessReasonText))].map(reason=><li key={reason}>{displayText(reason)}</li>)}</ul>}
  </>}
 </section>;
}
