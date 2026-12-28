import { useState, type ReactNode } from 'react';
import { Landmark, ChevronRight, ChevronLeft, QrCode, AtSign, ShieldCheck } from 'lucide-react';
import { UpiPennyDropPanel } from './UpiPennyDropPanel';
import type { UpdTransport } from '@/lib/upiPennyDrop';
export type BankSetupMode = 'upi'|'upi_qr'|'upi_id'|'scan'|'manual'|null;
import { Button } from '@/components/ui/button';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import { BankVerificationPanel } from './BankVerificationPanel';
import { BankSetupIllustration, UpiLogoRow } from './UpiAppVisuals';
import { BANK_CONSENT_TEXT, type BankVerificationTransport, type VerificationSession } from '@/lib/bankVerification';

/** Signup never invents an authenticated worker. Only the isolated review injects a simulated session. */
export function SignupBankSetup({ disabled = false, accountId, transport, simulated = false, onboarding = false, scan, fields, onLater, onMode, onApproved, upiPennyDrop, registeredName = '', intentOption = false }: {
 /** Keeps the existing ₹1 UPI app verification reachable where that separate service is switched on. */
 intentOption?: boolean;
 /** Cashfree UPI ID verification: when supplied, the three-option menu replaces the ₹1 intent card. */
 upiPennyDrop?: UpdTransport; registeredName?: string;
 disabled?: boolean; accountId?: string; transport?: BankVerificationTransport; simulated?: boolean; onboarding?: boolean;
 scan: ReactNode; fields: ReactNode; onLater?: () => void; onMode?: (mode: BankSetupMode) => void; onApproved?: (bank: VerificationSession) => void;
}) {
 useWorkerLanguage();
 const [mode, setMode] = useState<BankSetupMode>(null);
 const option = (next: BankSetupMode, Icon: typeof Landmark, title: string, subtitle: string) => <button type="button" key={next} disabled={disabled} onClick={()=>choose(next)} data-testid={`bank-option-${next}`} className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:bg-muted disabled:opacity-50"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Icon className="h-5 w-5" aria-hidden/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{displayText(title)}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText(subtitle)}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden/></button>;
 const choose = (next: typeof mode) => { setMode(next); onMode?.(next); };
 return <section className="space-y-3" data-testid="signup-bank-setup">
  {mode === null && upiPennyDrop && accountId ? <>
   <div className="space-y-3 text-center"><BankSetupIllustration/><h2 className="text-2xl font-bold tracking-tight">{displayText('Bank Account Setup')}</h2></div>
   {option('upi_qr', QrCode, 'Scan UPI QR Code', 'Scan your personal UPI QR code to verify your bank account.')}
   {option('upi_id', AtSign, 'Enter UPI ID', 'Type your UPI ID to verify your bank account.')}
   {option('manual', Landmark, 'Add Bank Account', 'Scan your passbook or enter bank details manually.')}
   {intentOption && option('upi', ShieldCheck, 'Verify Bank Account Using UPI', 'No bank details needed.')}
  </> : mode === null ? <>
   <div className="space-y-3 text-center"><BankSetupIllustration/><h2 className="text-2xl font-bold tracking-tight">{displayText('Bank Account Setup')}</h2></div>
   <div className="space-y-2 rounded-2xl border border-primary/20 bg-primary/5 p-3 text-center">
    <span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{displayText('Recommended')}</span>
    <h3 className="pt-1 text-lg font-semibold">{displayText('Verify with UPI')}</h3>
    <p className="text-sm text-muted-foreground">{displayText('No bank details needed.')}</p><UpiLogoRow/>
    <Button type="button" className="h-12 w-full rounded-xl text-base font-semibold" disabled={disabled} onClick={()=>choose('upi')}>{displayText('Verify Now')}<ChevronRight className="ml-1 h-4 w-4" aria-hidden/></Button>
   </div>
    <button type="button" disabled={disabled} onClick={()=>choose('manual')} className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:bg-muted disabled:opacity-50"><span className="rounded-lg bg-muted p-2 text-primary"><Landmark className="h-5 w-5" aria-hidden/></span><span className="flex-1"><span className="block text-sm font-semibold">{displayText('Add Bank Account Manually')}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText('Scan your passbook or enter bank details manually.')}</span></span><ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden/></button>
  </> : <>
   <Button type="button" variant="ghost" className="h-9 -ml-2 px-2 text-xs" disabled={disabled} onClick={()=>choose(null)}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden/>{displayText('Choose another bank option')}</Button>
   {(mode === 'upi_qr' || mode === 'upi_id') ? (upiPennyDrop && accountId ? <UpiPennyDropPanel key={mode} accountId={accountId} registeredName={registeredName} method={mode === 'upi_qr' ? 'qr' : 'id'} transport={upiPennyDrop} simulated={simulated} onManual={()=>choose('manual')}/> : null) : mode === 'upi' ? accountId ? <BankVerificationPanel accountId={accountId} registeredName={registeredName} transport={transport} simulated={simulated} onboarding={onboarding} onApproved={onApproved} onManual={()=>choose('manual')}/> : <div className="space-y-4 text-center" data-testid="onboarding-verification-unavailable">
    <BankSetupIllustration security/><h3 className="text-xl font-bold">{displayText('UPI Verification')}</h3><p className="text-5xl font-bold tracking-tight text-primary">₹1</p>
    <p className="text-xs text-muted-foreground">{displayText('The ₹1 verification payment is refundable. We show a refund only after provider confirmation.')}</p><UpiLogoRow/>
    <p className="rounded-xl bg-muted p-3 text-sm">{displayText('UPI bank verification is temporarily unavailable. Please add your bank account manually.')}</p>
    <details className="text-left text-xs text-muted-foreground"><summary className="cursor-pointer py-2 font-medium">{displayText('Full consent details')}</summary><p className="pt-2 leading-relaxed">{displayText(BANK_CONSENT_TEXT)}</p></details>
    <Button type="button" className="h-12 w-full rounded-xl" disabled>{displayText('Verify with ₹1')}</Button>
   </div> : <div className="space-y-4" data-testid={`signup-${mode}-form`}>
    {scan}{fields}
   </div>}
  </>}
 </section>;
}
