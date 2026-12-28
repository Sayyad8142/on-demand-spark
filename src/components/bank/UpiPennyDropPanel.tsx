import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Camera, CheckCircle2, ImagePlus, Loader2, QrCode, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import { BankSetupIllustration } from './UpiAppVisuals';
import { extractUpiId, normalizeUpiId, readQrImage } from '@/lib/upiQr';
import { UPD_CONSENT_TEXT, UpiPennyDropFlow, canConfirmUpd, makeUpiPennyDropTransport, updBankComplete, updNameMismatch, updUnavailable, type UpdSession, type UpdTransport } from '@/lib/upiPennyDrop';

const UNAVAILABLE = 'UPI ID verification is temporarily unavailable. Please add your bank account manually.';
const errorText = (code: string) => updUnavailable(code) ? UNAVAILABLE
 : code === 'sandbox_vpa_not_allowed' ? 'This UPI ID cannot be verified in the sandbox test. Please add your bank account manually.'
 : code === 'consent_expired' ? 'Consent expired. Please tick the box again.'
 : code === 'invalid_request' ? 'Please enter a valid UPI ID.'
 : code === 'single_creation_used' || code === 'request_conflict' ? 'UPI ID verification has already been used. Please add your bank account manually.'
 : code === 'review_required' || code === 'not_confirmable' ? 'This account needs review and cannot be confirmed here. Please add your bank account manually.'
 : 'Could not check UPI ID verification. Check status before trying again.';
const stateText = (s: UpdSession) => s.state === 'confirmed' ? 'Sandbox bank verified — not usable for registration or payouts'
 : s.state === 'awaiting_confirmation' ? 'Bank details found. Please check and confirm.'
 : s.state === 'review_required' ? 'This account needs review and cannot be confirmed here. Please add your bank account manually.'
 : s.state === 'failed' ? (s.status === 'INVALID' ? 'This UPI ID is not valid. Please add your bank account manually.' : s.status === 'ACCOUNT_BLOCKED' ? 'This bank account is blocked. Please add another bank account manually.' : 'Bank verification failed')
 : 'Result unknown. Check status; do not verify again.';

/** Cashfree UPI Penny Drop (sandbox). Deliberately has no approval callback: its result can never continue registration. */
export function UpiPennyDropPanel({ accountId, registeredName, method, transport, simulated = false, readQr = readQrImage, onManual }: {
 accountId: string; registeredName: string; method: 'qr' | 'id'; transport?: UpdTransport; simulated?: boolean;
 readQr?: typeof readQrImage; onManual: () => void;
}) {
 useWorkerLanguage();
 const api = useMemo(() => transport ?? makeUpiPennyDropTransport(accountId), [transport, accountId]);
 const flow = useMemo(() => new UpiPennyDropFlow(accountId, api, typeof sessionStorage === 'undefined' ? undefined : sessionStorage), [accountId, api]);
 const view = useSyncExternalStore(flow.subscribe, flow.snapshot);
 useEffect(() => () => flow.dispose(), [flow]);
 useQuery({ queryKey: ['upi-penny-drop-session', accountId, api], queryFn: async () => { await flow.recover(); return true; }, gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
 const [upiId, setUpiId] = useState(''); const [touched, setTouched] = useState(false);
 const [consentAt, setConsentAt] = useState<number | null>(null); const [intended, setIntended] = useState(false);
 const [reading, setReading] = useState(false); const [qrMessage, setQrMessage] = useState<{ text: string; ok: boolean } | null>(null);
 const camera = useRef<HTMLInputElement>(null); const gallery = useRef<HTMLInputElement>(null); const qrBusy = useRef(false);
 const valid = normalizeUpiId(upiId);
 const write = useMutation({ mutationFn: async (action: 'create' | 'confirm') => { if (action === 'confirm') await flow.confirm(intended, registeredName); else await flow.start(upiId, consentAt !== null, consentAt); }, onSettled: () => { setConsentAt(null); setIntended(false); } });
 // A changed UPI ID always needs fresh consent.
 const edit = (value: string) => { setUpiId(value.replace(/\s/g, '').slice(0, 100)); setConsentAt(null); };
 const picked = async (input: HTMLInputElement) => {
  const file = input.files?.[0]; input.value = ''; // The photo is never kept in the file control.
  if (!file || qrBusy.current) return;
  qrBusy.current = true; setReading(true); setQrMessage(null);
  try {
   const image = await readQr(file);
   if (image.error) { setQrMessage({ ok: false, text: 'This image cannot be opened. Choose a JPG or PNG photo smaller than 12 MB.' }); return; }
   if (!image.text) { setQrMessage({ ok: false, text: 'Could not read a UPI QR code. Try a clearer photo or enter your UPI ID.' }); return; }
   const read = extractUpiId(image.text);
   if (read.ok === true) { edit(read.vpa); setTouched(true); setQrMessage({ ok: true, text: 'UPI ID read from the QR code. Please check it.' }); }
   else setQrMessage({ ok: false, text: read.reason === 'merchant_qr' ? 'This looks like a shop QR code. Scan your personal UPI QR code.' : read.reason === 'invalid_upi_id' ? 'This QR code does not contain a valid UPI ID.' : 'Could not read a UPI QR code. Try a clearer photo or enter your UPI ID.' });
  } catch { setQrMessage({ ok: false, text: 'Could not read a UPI QR code. Try a clearer photo or enter your UPI ID.' }); }
  finally { qrBusy.current = false; setReading(false); }
 };
 const s = view.session; const working = view.busy || write.isPending;
 const canStart = !s && view.recovered && view.ready && !view.error?.match(/^(single_creation_used|request_conflict)$/);
 const mismatch = updNameMismatch(s, registeredName);
 return <section className="space-y-3" data-testid="upi-penny-drop-panel" aria-label={displayText('Verify with UPI ID')}>
  <div className="space-y-2 text-center"><BankSetupIllustration security /><h3 className="text-xl font-bold">{displayText('Verify with UPI ID')}</h3></div>
  {simulated && <p role="note" className="rounded-lg bg-primary/5 px-3 py-2 text-center text-xs font-medium text-primary">{displayText('Simulated · No real payment')}</p>}
  <p role="note" className="rounded-lg bg-primary/5 px-3 py-2 text-sm">{displayText('Cashfree UPI Penny Drop · Sandbox test only')}{' '}{displayText('Sandbox bank details cannot complete real registration. Add your bank account manually to register.')}</p>
  {!s && <>
   {method === 'qr' && <div className="min-w-0 space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3" aria-busy={reading}>
    <div className="flex items-center gap-2"><QrCode className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /><h4 className="text-sm font-semibold">{displayText('Scan your personal UPI QR code')}</h4></div>
    <p className="text-xs text-muted-foreground">{displayText('Only your UPI ID is read from the QR code. No payment is started.')}</p>
    <div className="grid grid-cols-2 gap-2">
     <Button type="button" variant="outline" className="h-12 min-w-0 gap-2 rounded-lg bg-background px-2 text-sm" disabled={reading || working} onClick={() => camera.current?.click()}><Camera className="h-4 w-4 shrink-0" aria-hidden />{displayText('Camera')}</Button>
     <Button type="button" variant="outline" className="h-12 min-w-0 gap-2 rounded-lg bg-background px-2 text-sm" disabled={reading || working} onClick={() => gallery.current?.click()}><ImagePlus className="h-4 w-4 shrink-0" aria-hidden />{displayText('Gallery')}</Button>
    </div>
    <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" data-testid="upi-qr-camera" onChange={e => void picked(e.currentTarget)} />
    <input ref={gallery} type="file" accept="image/*" className="hidden" data-testid="upi-qr-gallery" onChange={e => void picked(e.currentTarget)} />
    {reading && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />{displayText('Reading QR code…')}</p>}
    {qrMessage && <p role="status" className={qrMessage.ok ? 'flex items-start gap-1.5 text-xs font-medium' : 'text-sm text-muted-foreground'}>{qrMessage.ok && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />}{displayText(qrMessage.text)}</p>}
   </div>}
   <div className="space-y-1.5">
    <Label htmlFor="upi-penny-drop-id" className="text-sm font-medium">{displayText('UPI ID')}</Label>
    <Input id="upi-penny-drop-id" value={upiId} inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={100} placeholder="name@bank" disabled={working}
     aria-invalid={touched && !!upiId && !valid} aria-describedby="upi-penny-drop-id-hint" className={`h-12 rounded-xl text-base ${touched && upiId && !valid ? 'border-destructive focus-visible:ring-destructive' : valid ? 'border-success' : ''}`}
     onChange={e => { edit(e.target.value); setTouched(true); }} onBlur={() => setTouched(true)} />
    <p id="upi-penny-drop-id-hint" role={touched && upiId && !valid ? 'alert' : undefined} className={`min-h-4 text-xs ${touched && upiId && !valid ? 'text-destructive' : 'text-muted-foreground'}`}>{touched && upiId && !valid ? displayText('Please enter a valid UPI ID.') : valid ? displayText('UPI ID format is valid. It is not verified yet.') : ''}</p>
   </div>
   {canStart ? <>
    <div className="rounded-xl border p-3"><label className="flex items-start gap-3 text-sm"><Checkbox checked={consentAt !== null} disabled={working || !valid} onCheckedChange={v => setConsentAt(v === true ? Date.now() : null)} aria-label={displayText(UPD_CONSENT_TEXT)} className="mt-0.5 shrink-0" /><span>{displayText('I agree to verify my bank account with this UPI ID and to the consent details.')}</span></label>
     <details className="ml-7 mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer py-1 font-medium">{displayText('Full consent details')}</summary><p className="pt-2 leading-relaxed">{displayText(UPD_CONSENT_TEXT)}</p></details></div>
    <Button type="button" className="h-12 w-full rounded-xl font-semibold" disabled={!valid || consentAt === null || working} onClick={() => write.mutate('create')}><ShieldCheck className="mr-2 h-4 w-4" aria-hidden />{displayText('Verify UPI ID')}</Button>
   </> : view.recovered && <Button type="button" className="h-12 w-full rounded-xl font-semibold" disabled><ShieldCheck className="mr-2 h-4 w-4" aria-hidden />{displayText('Verify UPI ID')}</Button>}
   {view.recovered && !view.ready && !view.error && <p role="status" className="text-sm text-muted-foreground">{displayText(UNAVAILABLE)}</p>}
  </>}
  {view.busy && <p role="status" className="flex items-center justify-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{displayText('Checking...')}</p>}
  {view.uncertain && !s && !view.busy && <p role="status" className="text-sm">{displayText('Result unknown. Check status; do not verify again.')}</p>}
  {view.error && <p role="status" className="text-sm text-muted-foreground">{displayText(errorText(view.error))}</p>}
  {s && <>
   <p role="status" className="text-sm font-medium">{displayText(stateText(s))}</p>
   {mismatch && <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive bg-destructive/5 p-3 text-sm font-medium text-destructive" data-testid="upi-name-mismatch"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{displayText('Name mismatch: the bank account holder name does not match your registered name.')}</p>}
   {updBankComplete(s) && <dl className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm" data-testid="upi-penny-drop-bank">
    {[[displayText('Your registered name'), registeredName], [displayText('Account holder name'), s.holder], [displayText('Bank name'), s.bank], [displayText('Account'), s.masked], [displayText('IFSC code'), s.ifsc]].map(([k, v]) => <div className="flex justify-between gap-3" key={k}><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v}</dd></div>)}
   </dl>}
   {!mismatch && s.status === 'VALID' && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />{displayText('Name matches your registration.')}</p>}
   {canConfirmUpd(s, registeredName) && <>
    <label className="flex items-start gap-3 text-sm"><Checkbox checked={intended} disabled={working} onCheckedChange={v => setIntended(v === true)} aria-label={displayText('I confirm this is the bank account I intend to use.')} /><span>{displayText('I confirm this is the bank account I intend to use.')}</span></label>
    <Button type="button" className="h-auto min-h-11 w-full rounded-xl" disabled={!intended || working} onClick={() => write.mutate('confirm')}>{displayText('Confirm bank account')}</Button>
   </>}
  </>}
  {(!!s || !!view.error || view.uncertain || (view.recovered && !view.ready)) && <Button type="button" variant="outline" className="min-h-11 w-full rounded-xl" disabled={working} onClick={() => { setIntended(false); void flow.check(); }}>{displayText('Check status')}</Button>}
  <Button type="button" variant={s?.state === 'confirmed' || s?.state === 'review_required' || s?.state === 'failed' || (view.recovered && !view.ready) ? 'default' : 'ghost'} className="min-h-11 w-full rounded-xl" disabled={working} onClick={onManual}>{displayText('Add bank account manually')}</Button>
 </section>;
}
