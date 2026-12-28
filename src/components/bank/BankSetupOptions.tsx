import {Button} from '@/components/ui/button';
import {displayText,useWorkerLanguage} from '@/i18n/display';
import type {BankVerificationTransport} from '@/lib/bankVerification';
/** Collection only. Historical verification modules are not active payout controls. */
export function BankSetupOptions({onSelect,disabled=false}:{accountId?:string;onSelect?:(mode:'scan'|'manual'|'upi')=>void;disabled?:boolean;transport?:BankVerificationTransport;onChanged?:()=>void}){
 useWorkerLanguage();return <div className="grid gap-2" data-testid="bank-setup-options">{(['scan','manual'] as const).map(mode=><Button key={mode} type="button" variant="outline" className="min-h-12 h-auto whitespace-normal justify-start" disabled={disabled} onClick={()=>onSelect?.(mode)}>{displayText(mode==='scan'?'Scan Bank Passbook':'Enter Bank Details Manually')}</Button>)}</div>;
}
