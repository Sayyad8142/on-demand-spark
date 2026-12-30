import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Landmark, ChevronRight, ChevronLeft, ScanLine, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import type { BankVerificationTransport, VerificationSession } from '@/lib/bankVerification';
import type { UpdTransport } from '@/lib/upiPennyDrop';
export type BankSetupMode = 'bulkpe'|'upi'|'upi_qr'|'upi_id'|'scan'|'manual'|null;
/** Bank choice only. Instant verification renders the caller's own panel; nothing here contacts a provider. */
export function SignupBankSetup({disabled=false,required=false,instant,instantAvailable=false,resumeInstant=false,scan,fields,onLater,onMode}: {
 disabled?:boolean;required?:boolean;instant?:ReactNode;instantAvailable?:boolean|null;resumeInstant?:boolean;scan:ReactNode;fields:ReactNode;onLater?:()=>void;onMode?:(mode:BankSetupMode)=>void;
 accountId?:string;transport?:BankVerificationTransport;simulated?:boolean;onboarding?:boolean;
 onApproved?:(bank:VerificationSession)=>void;upiPennyDrop?:UpdTransport;registeredName?:string;intentOption?:boolean;
}) {
 useWorkerLanguage();const [mode,setMode]=useState<BankSetupMode>(null);
 const [instantOpened,setInstantOpened]=useState(false);
 const choose=(next:BankSetupMode)=>{if(next==='bulkpe')setInstantOpened(true);setMode(next);onMode?.(next);};
 // A verification the server already holds reopens once, so a worker returning from payment sees its status.
 const resumed=useRef(false);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{if(resumeInstant&&!resumed.current&&mode===null){resumed.current=true;choose('bulkpe');}},[resumeInstant]);
 const option=(next:'scan'|'manual',title:string,subtitle:string)=><button type="button" disabled={disabled} data-testid={`bank-option-${next}`} onClick={()=>choose(next)} className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left disabled:opacity-50"><span className="rounded-lg bg-primary/10 p-2 text-primary">{next==='scan'?<ScanLine className="h-5 w-5" aria-hidden/>:<Landmark className="h-5 w-5" aria-hidden/>}</span><span className="min-w-0 flex-1"><span className="block text-base font-semibold">{displayText(title)}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText(subtitle)}</span></span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden/></button>;
 return <section className="space-y-3" data-testid="signup-bank-setup">
  {mode===null?<><h2 className="text-xl font-bold">{displayText('Bank Account Details')}</h2><p className="text-sm text-muted-foreground">{displayText(required?'Choose how to add your bank account.':'Bank details are optional.')}</p>
   {required&&<button type="button" disabled={disabled} data-testid="bank-option-bulkpe" onClick={()=>choose('bulkpe')} className="flex min-h-20 w-full items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-4 text-left shadow-sm disabled:opacity-50"><span className="rounded-lg bg-primary/10 p-2 text-primary"><ShieldCheck className="h-6 w-6" aria-hidden/></span><span className="min-w-0 flex-1"><span className="mb-1 inline-block rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{displayText('Recommended')}</span><span className="block text-base font-semibold">{displayText('Instant Bank Verification')}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText('BulkPe Reverse Penny Drop')}</span><span className="block pt-1 text-xs text-muted-foreground">{displayText(instantAvailable===null?'Checking...':instantAvailable?'Verify with a ₹1 UPI payment from your own bank account.':'Currently unavailable')}</span></span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden/></button>}
   {option('scan','Scan Bank Passbook','Take a photo or choose an image. Review before saving.')}
   {option('manual','Enter Bank Details Manually','Enter your account number and IFSC code.')}
  </>:<><Button type="button" variant="ghost" className="min-h-11 h-auto whitespace-normal" disabled={disabled} onClick={()=>choose(null)}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden/>{displayText('Choose another bank option')}</Button><div className="space-y-4" data-testid={`signup-${mode}-form`}>{mode==='bulkpe'?(instant?null:<section className="space-y-3 rounded-xl border bg-card p-4"><ShieldCheck className="h-7 w-7 text-primary" aria-hidden/><h3 className="text-lg font-semibold">{displayText('Instant Bank Verification')}</h3><p role="status" className="text-sm leading-relaxed">{displayText('BulkPe verification is not available during registration yet. Verification has not started and no payment has been requested.')}</p><p className="text-sm text-muted-foreground">{displayText('Enter or scan your bank details to continue. Submitting details does not verify bank ownership.')}</p><Button type="button" variant="outline" className="min-h-12 h-auto w-full whitespace-normal" disabled={disabled} onClick={()=>choose('scan')}>{displayText('Scan Bank Passbook')}</Button><Button type="button" className="min-h-12 h-auto w-full whitespace-normal" disabled={disabled} onClick={()=>choose('manual')}>{displayText('Enter Bank Details Manually')}</Button></section>):<>{scan}{fields}</>}</div></>}
  {/* Stays mounted once opened so its one-request and one-registration latches survive switching options. */}
  {instant&&instantOpened&&<div hidden={mode!=='bulkpe'} data-testid="signup-instant-panel">{instant}</div>}
  {onLater&&<Button type="button" variant="outline" className="h-12 w-full text-base" disabled={disabled} onClick={onLater}>{displayText('Skip for Now')}</Button>}
 </section>;
}
