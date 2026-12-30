import { useState, type ReactNode } from 'react';
import { Landmark, ChevronRight, ChevronLeft, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import type { BankVerificationTransport, VerificationSession } from '@/lib/bankVerification';
import type { UpdTransport } from '@/lib/upiPennyDrop';
export type BankSetupMode = 'upi'|'upi_qr'|'upi_id'|'scan'|'manual'|null;
/** Optional bank collection only. No verification transport is ever invoked here. */
export function SignupBankSetup({disabled=false,required=false,scan,fields,onLater,onMode}: {
 disabled?:boolean;required?:boolean;scan:ReactNode;fields:ReactNode;onLater?:()=>void;onMode?:(mode:BankSetupMode)=>void;
 accountId?:string;transport?:BankVerificationTransport;simulated?:boolean;onboarding?:boolean;
 onApproved?:(bank:VerificationSession)=>void;upiPennyDrop?:UpdTransport;registeredName?:string;intentOption?:boolean;
}) {
 useWorkerLanguage();const [mode,setMode]=useState<BankSetupMode>(null);
 const choose=(next:BankSetupMode)=>{setMode(next);onMode?.(next);};
 const option=(next:'scan'|'manual',title:string,subtitle:string)=><button type="button" disabled={disabled} data-testid={`bank-option-${next}`} onClick={()=>choose(next)} className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left disabled:opacity-50"><span className="rounded-lg bg-primary/10 p-2 text-primary">{next==='scan'?<ScanLine className="h-5 w-5" aria-hidden/>:<Landmark className="h-5 w-5" aria-hidden/>}</span><span className="min-w-0 flex-1"><span className="block text-base font-semibold">{displayText(title)}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText(subtitle)}</span></span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden/></button>;
 return <section className="space-y-3" data-testid="signup-bank-setup">
  {mode===null?<><h2 className="text-xl font-bold">{displayText('Bank Account Details')}</h2><p className="text-sm text-muted-foreground">{displayText(required?'Please enter your bank details again.':'Bank details are optional.')}</p>
   {option('scan','Scan Bank Passbook','Take a photo or choose an image. Review before saving.')}
   {option('manual','Enter Bank Details Manually','Enter your account number and IFSC code.')}
  </>:<><Button type="button" variant="ghost" className="min-h-11 h-auto whitespace-normal" disabled={disabled} onClick={()=>choose(null)}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden/>{displayText('Choose another bank option')}</Button><div className="space-y-4" data-testid={`signup-${mode}-form`}>{scan}{fields}</div></>}
  {onLater&&<Button type="button" variant="outline" className="h-12 w-full text-base" disabled={disabled} onClick={onLater}>{displayText('Skip for Now')}</Button>}
 </section>;
}
