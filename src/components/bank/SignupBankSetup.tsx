import { useEffect, useRef, useState, cloneElement, isValidElement, type ReactNode } from 'react';
import { Landmark, ChevronRight, ChevronLeft, ScanLine, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import type { BankVerificationTransport, VerificationSession } from '@/lib/bankVerification';
import type { UpdTransport } from '@/lib/upiPennyDrop';
export type BankSetupMode = 'bulkpe'|'upi'|'upi_qr'|'upi_id'|'scan'|'manual'|null;
/** Choice presentation only; the retained instant panel owns the existing verification lifecycle. */
export function SignupBankSetup({disabled=false,required=false,embedded=false,instant,instantAvailable=false,resumeInstant=false,scan,fields,onLater,onMode}: {
 disabled?:boolean;required?:boolean;embedded?:boolean;instant?:ReactNode;instantAvailable?:boolean|null;resumeInstant?:boolean;scan:ReactNode;fields:ReactNode;onLater?:()=>void;onMode?:(mode:BankSetupMode)=>void;
 accountId?:string;transport?:BankVerificationTransport;simulated?:boolean;onboarding?:boolean;
 onApproved?:(bank:VerificationSession)=>void;upiPennyDrop?:UpdTransport;registeredName?:string;intentOption?:boolean;
}) {
 useWorkerLanguage();const [mode,setMode]=useState<BankSetupMode>(null);
 const [instantOpened,setInstantOpened]=useState(false);
 const choose=(next:BankSetupMode)=>{if(next==='bulkpe')setInstantOpened(true);setMode(next);onMode?.(next);};
 const resumed=useRef(false);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{if(resumeInstant&&!resumed.current&&mode===null){resumed.current=true;choose('bulkpe');}},[resumeInstant]);
 useEffect(()=>{const back=(event:Event)=>{if(mode!==null){event.preventDefault();if(!disabled)choose(null);}};window.addEventListener('bank-onboarding-back',back);return()=>window.removeEventListener('bank-onboarding-back',back);});
 const option=(next:'scan'|'manual',title:string)=><button type="button" disabled={disabled} data-testid={`bank-option-${next}`} onClick={()=>choose(next)} className="flex min-h-14 w-full items-center gap-3 rounded-[14px] border border-border bg-background px-4 py-3 text-left transition-colors disabled:opacity-50"><span className="text-foreground">{next==='scan'?<ScanLine className="h-6 w-6" aria-hidden/>:<Landmark className="h-6 w-6" aria-hidden/>}</span><span className="flex-1 text-base font-semibold">{displayText(title)}</span><ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden/></button>;
 const choices=mode===null||mode==='bulkpe';
 return <section className="space-y-4" data-testid="signup-bank-setup">
  {mode==='bulkpe'&&!embedded&&<Button variant="ghost" disabled={disabled} onClick={()=>choose(null)}>{displayText('Choose another bank option')}</Button>}
  {choices?<><Landmark className="mt-4 h-9 w-9 text-primary" aria-hidden/><div className="space-y-2"><h1 className="text-2xl font-semibold tracking-tight">{displayText('Add Bank Account')}</h1><p className="text-base text-muted-foreground">{displayText('Choose any one option.')}</p></div>
   <div className="space-y-3 pt-2">{required&&<button type="button" disabled={disabled} data-testid="bank-option-bulkpe" onClick={()=>choose('bulkpe')} className="flex min-h-20 w-full items-center gap-3 rounded-[14px] bg-primary px-4 py-3 text-left text-primary-foreground transition-colors disabled:opacity-50"><ShieldCheck className="h-6 w-6 shrink-0" aria-hidden/><span className="min-w-0 flex-1"><span className="block text-base font-semibold">{displayText('Instant Verification')}</span><span className="block pt-1 text-sm">{displayText(instantAvailable===null?'Checking...':instantAvailable?'Verify using ₹1 UPI payment.':'Currently unavailable')}</span></span><ChevronRight className="h-5 w-5 shrink-0" aria-hidden/></button>}
   {option('scan','Scan Passbook')}{option('manual','Enter Bank Details')}</div>
  </>:<>{!embedded&&<Button type="button" variant="ghost" className="min-h-12 h-auto px-0 text-muted-foreground" disabled={disabled} onClick={()=>choose(null)}><ChevronLeft className="mr-1 h-5 w-5" aria-hidden/>{displayText('Choose another bank option')}</Button>}<div className="space-y-3" data-testid={`signup-${mode}-form`}>{scan}{fields}</div></>}
  {/* The flow stays mounted; only its presentation sheet opens/closes. */}
  {instantOpened&&<div hidden={mode!=='bulkpe'} data-testid="signup-instant-panel">{instant?(isValidElement(instant)&&typeof instant.type!=='string'?cloneElement(instant as React.ReactElement<{sheetOpen?:boolean;onSheetClose?:()=>void}>,{sheetOpen:mode==='bulkpe',onSheetClose:()=>choose(null)}):instant):<><p role="status">{displayText('Instant verification is temporarily unavailable. No payment was requested.')}</p></>}</div>}

  {onLater&&<Button type="button" variant="outline" className="h-12 w-full rounded-[14px] text-base" disabled={disabled} onClick={onLater}>{displayText('Skip for Now')}</Button>}
 </section>;
}
