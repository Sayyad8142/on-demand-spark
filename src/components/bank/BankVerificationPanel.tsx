import { useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ShieldCheck, Loader2, QrCode } from 'lucide-react';
import { BankSetupIllustration, UPI_APPS, UpiAppLogo } from './UpiAppVisuals';
import { canLaunchBankUpi, launchBankUpi } from '@/lib/bankUpiLauncher';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { displayText, useWorkerLanguage, displayLocale } from '@/i18n/display';
import { BANK_CONSENT_TEXT, CASHFREE_CONSENT_TEXT, CASHFREE_SANDBOX_PROVIDER, BankVerificationFlow, canConfirmVerification, canRetryVerification, unavailableVerification, VERIFICATION_STATE_TEXT, verificationErrorText, makeAuthenticatedBankTransport, bankVerificationStagingEnabled, parsePayoutReadiness, boundedBankRead, readinessReasonText, verificationNameMismatch, type BankVerificationTransport, type PayoutReadiness } from '@/lib/bankVerification';
import { refreshPayoutReads } from '@/lib/payoutRefresh';

export function BankVerificationPanel({ accountId, transport, onChanged, onUnavailable, simulated = false, onboarding = false, onApproved, registeredName = '', onManual }: { accountId: string; transport?: BankVerificationTransport; onChanged?: () => void; onUnavailable?: () => void; simulated?: boolean; onboarding?: boolean; onApproved?: (bank: import('@/lib/bankVerification').VerificationSession) => void; registeredName?:string; onManual?:()=>void }) {
 useWorkerLanguage();
 const api = useMemo(() => transport ?? makeAuthenticatedBankTransport(accountId), [transport, accountId]);
 const flow = useMemo(() => new BankVerificationFlow(accountId, api, typeof sessionStorage === 'undefined' ? undefined : sessionStorage, 12000, onboarding), [accountId,api,onboarding]);
 const view = useSyncExternalStore(flow.subscribe, flow.snapshot);
 const [consent, setConsent] = useState(false); const [intended, setIntended] = useState(false);
 const [simulatedApp, setSimulatedApp] = useState<string|null>(null);
 const client = useQueryClient();
 const [appActive,setAppActive]=useState(true);
 const pollCount=useRef(0);useEffect(()=>{pollCount.current=0;},[view.session?.id]);
 useQuery({ queryKey: ['bank-verification-session',accountId,api], queryFn: async () => { await flow.recover(); return true; }, gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
 const write = useMutation({ mutationFn: async (action: 'create'|'retry'|'confirm'|'replay') => { if (action === 'confirm') await flow.confirm(intended); else if(action==='replay')await flow.replayCreation(consent); else await flow.start(consent,action === 'retry'); }, onSettled: async () => { setIntended(false); setConsent(false); await refreshPayoutReads(client); onChanged?.(); } });
 useEffect(() => { const refresh = () => { setIntended(false); void flow.check(); void refreshPayoutReads(client); }; const visible = () => { if (document.visibilityState === 'visible') refresh(); }; window.addEventListener('focus',refresh); window.addEventListener('online',refresh); document.addEventListener('visibilitychange',visible);
  const native = Capacitor.isNativePlatform() ? NativeApp.addListener('appStateChange',({isActive}) => { setAppActive(isActive); if (isActive) refresh(); }) : null;
  return () => { window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh); document.removeEventListener('visibilitychange',visible); void native?.then(h => h.remove()); flow.dispose(); };
 },[flow,client]);
 useEffect(() => { setIntended(false); setConsent(false); },[view.session?.id,view.session?.state,view.provider]);
 useEffect(() => { if (!view.error && view.session && !view.session.sandbox && !view.session.notRegistrable && (!verificationNameMismatch(view.session,registeredName) || view.session.reviewedByAdmin) && (view.session.state === 'applied' || (view.session.state === 'confirmed' && (onboarding || view.session.pendingRegistration)))) onApproved?.(view.session); },[view.session,view.error,onApproved,onboarding,registeredName]);
 useEffect(() => { if (unavailableVerification(view.error)) onUnavailable?.(); },[view.error,onUnavailable]);
 // Bounded foreground reconciliation retrieves QR/app results without creating another payment.
 useQuery({queryKey:['bank-verification-progress',accountId,api,view.session?.id],queryFn:async()=>{pollCount.current+=1;await flow.check();return true;},
  enabled:onboarding && !simulated && appActive && !!view.session && ['reserved','creating','pending','unknown'].includes(view.session.state),
  initialData:true,staleTime:Infinity,gcTime:0,retry:false,refetchOnMount:false,refetchOnWindowFocus:false,
  refetchInterval:()=>pollCount.current<60?5000:false,refetchIntervalInBackground:false});
 const [intentElapsed, setIntentElapsed] = useState(false);
 useEffect(() => { const expiry = view.session?.expiresAt ? Date.parse(view.session.expiresAt) : NaN; setIntentElapsed(!Number.isFinite(expiry) || expiry <= Date.now()); if (!Number.isFinite(expiry)) return; const timer = setTimeout(() => setIntentElapsed(true), Math.min(2147483647,Math.max(0,expiry-Date.now()))); return () => clearTimeout(timer); },[view.session?.expiresAt,view.session?.id]);
 const [availableApps,setAvailableApps] = useState<Record<string,boolean>>({});
 const [launchError,setLaunchError] = useState(false);
 const [showQr,setShowQr] = useState(false);
 useEffect(() => { let alive=true; setAvailableApps({}); if (!simulated && Capacitor.isNativePlatform()) { void Promise.all(Object.entries(view.session?.links ?? {}).map(async ([key,url]) => [key,await canLaunchBankUpi(url!)] as const)).then(rows=>{if(alive) setAvailableApps(Object.fromEntries(rows));}); } return ()=>{alive=false;}; },[view.session?.links,simulated]);
 const s = view.session; const disabled = unavailableVerification(view.error); const canStart = !s && view.recovered && !view.uncertain && !view.error && view.serviceReady && !disabled;
 const cashfree=view.provider===CASHFREE_SANDBOX_PROVIDER;
 const replay=cashfree && !s && view.uncertain && view.recovered && view.serviceReady && !view.error;
 const mismatch=verificationNameMismatch(s,registeredName);
 const bankEvidence=s && (s.state==='confirmed' || s.state==='applied' ? 'Bank account confirmed' : s.state==='review_required' ? 'Bank details require authorized review' : s.state==='awaiting_confirmation' ? 'Bank details ready for confirmation' : 'Bank details not yet confirmed');
 const consentText=cashfree?CASHFREE_CONSENT_TEXT:BANK_CONSENT_TEXT;
 const retry = view.serviceReady && canRetryVerification(s) && !disabled && !view.uncertain && view.error !== "retry_not_safe" && view.error !== "verification_in_progress";
 return <section className="space-y-3" data-testid="bank-verification-panel" aria-label={displayText('Verify Bank Account Using UPI — Recommended')}>
  <div className={s ? "flex items-center justify-center gap-4 rounded-xl bg-primary/5 p-3 text-center" : "space-y-2 text-center"}><BankSetupIllustration security/><div><h3 className="text-xl font-bold">{displayText('UPI Verification')}</h3><p className="text-5xl font-bold tracking-tight text-primary">₹1</p><p className="text-xs text-muted-foreground">{displayText('One-time bank verification')}</p></div></div>
  {simulated && <p role="note" className="rounded-lg bg-primary/5 px-3 py-2 text-center text-xs font-medium text-primary">{displayText('Simulated · No real payment')}</p>}
  {cashfree && <p role="note" className="rounded-lg bg-primary/5 px-3 py-2 text-sm">{displayText('Cashfree Secure ID · Sandbox test only')}{' '}{displayText('Sandbox bank details cannot complete real registration. Add your bank account manually to register.')}</p>}
  {!s && view.recovered && !canStart && <Button type="button" className="h-12 w-full rounded-xl font-semibold" disabled><ShieldCheck className="mr-2 h-4 w-4" aria-hidden/>{displayText('Verify with ₹1')}</Button>}
  {(canStart || retry || replay) && <>
   <p className="text-center text-xs leading-relaxed text-muted-foreground">{displayText('The ₹1 verification payment is refundable. We show a refund only after provider confirmation.')}</p>
   <div className="rounded-xl border p-3"><label className="flex items-start gap-3 text-sm"><Checkbox checked={consent} onCheckedChange={v => setConsent(v === true)} disabled={view.busy} aria-label={displayText(consentText)} className="mt-0.5 shrink-0" /><span>{displayText('I agree to the ₹1 bank verification and consent details.')}</span></label>
   <details className="ml-7 mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer py-1 font-medium">{displayText('Full consent details')}</summary><p className="pt-2 leading-relaxed">{displayText(consentText)}</p></details></div>
   <Button type="button" className="h-12 w-full rounded-xl font-semibold" disabled={!consent || view.busy || write.isPending} onClick={() => write.mutate(replay?'replay':retry ? 'retry' : 'create')}><ShieldCheck className="mr-2 h-4 w-4" aria-hidden/>{displayText(replay?'Recover the same verification':retry ? 'Start another verification' : 'Verify with ₹1')}</Button>
  </>}
  {onboarding && view.recovered && !view.serviceReady && <p role="status" className="text-sm text-muted-foreground">{displayText('UPI bank verification is temporarily unavailable. Please add your bank account manually.')}</p>}
  {view.busy && <p role="status" className="flex items-center justify-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden/>{displayText('Checking...')}</p>}
  {view.uncertain && <p role="status" className="text-sm">{displayText('Payment outcome unknown. Check the same session; do not pay again.')}</p>}
  {view.error && <p role="status" className="text-sm text-muted-foreground">{displayText(onboarding && unavailableVerification(view.error) ? 'UPI bank verification is temporarily unavailable. Please add your bank account manually.' : verificationErrorText(view.error))}</p>}
  {s && <>
   <p role="status" className="text-sm font-medium">{displayText(s.sandbox && s.state==='confirmed'?'Sandbox bank account confirmed — not valid for registration.':onboarding && s.state === 'confirmed' ? 'Bank account confirmed for registration.' : s.state === 'pending' && (s.intentExpired || intentElapsed) ? 'Verification link expired. Check status before trying again.' : VERIFICATION_STATE_TEXT[s.state])}</p>
   <dl className="space-y-2 rounded-xl border p-3 text-xs" data-testid="verification-statuses"><div><dt className="font-semibold">{displayText('Payment status')}</dt><dd>{displayText(s.payment==='observed'?'Payment observed by server evidence':'Payment status unknown')}</dd></div><div><dt className="font-semibold">{displayText('Bank verification status')}</dt><dd>{displayText(bankEvidence!)}</dd></div><div><dt className="font-semibold">{displayText('Refund status')}</dt><dd>{displayText(s.refund === 'confirmed_refunded' ? 'Refund confirmed by server evidence' : s.refund === 'confirmed_no_payment' ? 'No payment confirmed by server evidence' : 'Refund not yet confirmed')}</dd></div></dl>
   {s.masked && (canConfirmVerification(s) || s.state === "applied") && <dl className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm" data-testid="verification-bank">
    {[[displayText('Account holder name'),s.holder],[displayText('Bank name'),s.bank],[displayText('Account'),s.masked],[displayText('IFSC code'),s.ifsc]].filter(([,v]) => !!v).map(([k,v]) => <div className="flex justify-between gap-3" key={k}><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium break-words">{v}</dd></div>)}
   </dl>}
   {cashfree && s.bank?.startsWith('IFSC ') && <p className="text-xs text-muted-foreground">{displayText('This bank label is an IFSC descriptor, not a verified bank name.')}</p>}
   {mismatch && <div role="alert" className="space-y-1 rounded-xl border border-destructive bg-destructive/5 p-3 text-sm text-destructive"><p className="font-semibold">{displayText('Account holder name does not match your registration name.')}</p><p>{displayText('Use your own bank account or ask your manager for authorized review. Bank details cannot be edited here.')}</p>{s.reviewedByAdmin && <p>{displayText('Reviewed by Admin')}</p>}</div>}
   {!intentElapsed && s.state === 'pending' && (simulated || Object.keys(s.links).length > 0) && <>
    <p className="text-center text-xs text-muted-foreground">{displayText('Choose your UPI app')}</p>
    <div className="grid grid-cols-6 gap-2">{UPI_APPS.filter(app => simulated || !!s.links[app.key]).map(app=><button type="button" key={app.key} aria-label={displayText(app.name)} disabled={view.busy || (!simulated && (!Capacitor.isNativePlatform() || availableApps[app.key] !== true))} className={`flex items-center justify-center gap-1 rounded-xl border bg-card p-2 text-xs font-medium transition-colors hover:border-primary disabled:opacity-40 ${app.key === "bhim_url" || app.key === "intent_url" ? "col-span-3 min-h-14 flex-row" : "col-span-2 min-h-20 flex-col"}`} onClick={async()=>{setIntended(false);setLaunchError(false);if(s.intentExpired || !s.expiresAt || Date.parse(s.expiresAt) <= Date.now()) {void flow.check();return;}if(simulated) setSimulatedApp(app.name);else if(!await launchBankUpi(s.links[app.key]!)) setLaunchError(true);}}><UpiAppLogo name={app.name} logo={app.logo}/><span>{displayText(app.name)}</span></button>)}</div>
    {!simulated && !Capacitor.isNativePlatform() && <p className="text-center text-xs text-muted-foreground">{displayText('On a computer, scan the QR code with your UPI app when available.')}</p>}
    {launchError && <p role="status" className="text-xs text-muted-foreground">{displayText('Could not open this UPI app. Try another supported app or QR code.')}</p>}
   </>}
   {!intentElapsed && s.qr && <div className="text-center"><Button type="button" variant="outline" className="h-10 rounded-xl text-xs" onClick={()=>setShowQr(v=>!v)}><QrCode className="mr-2 h-4 w-4" aria-hidden/>{displayText('Scan QR code')}</Button>{showQr && <img src={s.qr} alt={displayText('UPI verification QR code')} className="mx-auto mt-3 h-44 w-44 object-contain" />}</div>}
   {!intentElapsed && s.webUrl && <a className="block rounded-xl border p-3 text-center text-sm font-medium" href={s.webUrl} target="_blank" rel="noopener noreferrer">{displayText('Open Cashfree sandbox verification')}</a>}
   {s.state === 'pending' && <p className="text-center text-xs text-muted-foreground">{displayText('Returning from a UPI app does not confirm verification. Check status.')}</p>}
   {simulated && s.state === 'pending' && simulatedApp && <div className="space-y-2 rounded-xl bg-primary/5 p-3 text-center" data-testid="simulated-upi-app"><p className="font-semibold">{displayText(simulatedApp)} · ₹1 · {displayText('Simulated payment')}</p><p className="text-xs text-muted-foreground">{displayText('Simulated · No real payment')}</p><Button type="button" className="w-full rounded-xl" disabled={view.busy} onClick={()=>{setSimulatedApp(null);void flow.check();}}>{displayText('Complete simulated payment and return')}</Button></div>}
   {canConfirmVerification(s) && <>
    <label className="flex items-start gap-3 text-sm"><Checkbox checked={intended} disabled={view.busy} onCheckedChange={v => setIntended(v === true)} aria-label={displayText('I confirm this is the bank account I intend to use.')} /><span>{displayText('I confirm this is the bank account I intend to use.')}</span></label>
    <Button type="button" className="w-full min-h-11 h-auto" disabled={!intended || view.busy || write.isPending} onClick={() => write.mutate('confirm')}>{displayText('Confirm bank account')}</Button>
   </>}
  </>}
  {(!!s || !!view.error || view.uncertain || (onboarding && view.recovered && !view.serviceReady)) && <Button type="button" variant="outline" className="w-full min-h-11 rounded-xl" disabled={view.busy} onClick={() => { setIntended(false); void flow.check(); void refreshPayoutReads(client); }}>{displayText('Check status')}</Button>}
  {onManual && <Button type="button" variant="outline" className="w-full min-h-11 h-auto whitespace-normal rounded-xl" disabled={view.busy || write.isPending} onClick={onManual}>{displayText('Add Bank Account Manually')}</Button>}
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
