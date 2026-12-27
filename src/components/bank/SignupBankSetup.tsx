import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import { BankVerificationPanel } from './BankVerificationPanel';
import { BANK_CONSENT_TEXT, type BankVerificationTransport, type VerificationSession } from '@/lib/bankVerification';

/** Signup never invents an authenticated worker. Simulated transport is injected only by the isolated review. */
export function SignupBankSetup({ disabled = false, accountId, transport, simulated = false, scan, fields, onLater, onMode, onApproved }: {
 disabled?: boolean; accountId?: string; transport?: BankVerificationTransport; simulated?: boolean;
 scan: ReactNode; fields: ReactNode; onLater: () => void; onMode?: (mode: 'upi'|'scan'|'manual'|null) => void; onApproved?: (bank: VerificationSession) => void;
}) {
 useWorkerLanguage();
 const [mode, setMode] = useState<'upi'|'scan'|'manual'|null>(null);
 const choose = (next: typeof mode) => { setMode(next); onMode?.(next); };
 return <section className="space-y-4" data-testid="signup-bank-setup">
  {mode === null ? <div className="grid gap-3">
   {(['upi','scan','manual'] as const).map((value,index) => <Button key={value} type="button" variant={value==='upi'?'default':'outline'} className="min-h-12 h-auto whitespace-normal justify-start text-left" disabled={disabled} onClick={()=>choose(value)}>{displayText(['Verify Bank Account Using UPI — Recommended','Scan Bank Passbook','Enter Bank Details Manually'][index])}</Button>)}
  </div> : <>
   <Button type="button" variant="ghost" disabled={disabled} onClick={()=>choose(null)}>{displayText('Choose another bank option')}</Button>
   {mode === 'upi' ? accountId ? <BankVerificationPanel accountId={accountId} transport={transport} simulated={simulated} onApproved={onApproved}/> : <div className="space-y-3" data-testid="onboarding-verification-unavailable">
    <h3 className="text-lg font-semibold">{displayText('Verify Bank Account Using UPI — Recommended')}</h3>
    <p className="text-sm text-muted-foreground">{displayText('Phone verification and secure worker setup are required before bank verification. You can finish registration and verify later.')}</p>
    <p className="text-sm">{displayText(BANK_CONSENT_TEXT)}</p>
    <Button type="button" className="w-full" disabled>{displayText('Verify with ₹1')}</Button>
   </div> : <div className="space-y-4" data-testid={`signup-${mode}-form`}>
    <h3 className="text-lg font-semibold">{displayText(mode==='scan'?'Scan Bank Passbook':'Enter Bank Details Manually')}</h3>
    {mode==='scan' && scan}{fields}
   </div>}
  </>}
  <Button type="button" variant="ghost" className="w-full min-h-11" disabled={disabled} onClick={onLater}>{displayText('Verify Later')}</Button>
  <p className="text-xs text-muted-foreground">{displayText('Bank details are optional. You can add them now or later in Payment Details.')}</p>
 </section>;
}