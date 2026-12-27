import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { displayText,useWorkerLanguage } from '@/i18n/display';
import { BankVerificationPanel } from './BankVerificationPanel';
import { bankVerificationStagingEnabled, type BankVerificationTransport } from '@/lib/bankVerification';
export function BankSetupOptions({accountId,onSelect,disabled=false,transport,onChanged}:{accountId?:string;onSelect?:(mode:'scan'|'manual'|'upi')=>void;disabled?:boolean;transport?:BankVerificationTransport;onChanged?:()=>void}) {
 useWorkerLanguage(); const [selected,setSelected]=useState<'upi'|'scan'|'manual'|null>(null);
 const [unavailable,setUnavailable]=useState(false);
 const available=!!transport || bankVerificationStagingEnabled();
 const choose=(mode:'scan'|'manual'|'upi')=>{setSelected(mode);onSelect?.(mode);};
 return <div className="space-y-3" data-testid="bank-setup-options">
  <div className="grid gap-2">
   {!unavailable && (available || !accountId) && <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal justify-start text-left" disabled={disabled} onClick={()=>choose('upi')}>{displayText('Verify Bank Account Using UPI — Recommended')}</Button>}
   <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal justify-start" disabled={disabled} onClick={()=>choose('scan')}>{displayText('Scan Bank Passbook')}</Button>
   <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal justify-start" disabled={disabled} onClick={()=>choose('manual')}>{displayText('Enter Bank Details Manually')}</Button>
  </div>
  {selected==='upi' && (!accountId ? <p role="status" className="text-sm text-muted-foreground">{displayText('Finish registration, then verify your bank in Payment Details. You can continue working.')}</p> : <BankVerificationPanel key={accountId} accountId={accountId} transport={transport} onChanged={onChanged} onUnavailable={()=>setUnavailable(true)}/>)}
 </div>;
}
