import { Landmark, ShieldCheck, Smartphone } from 'lucide-react';
import phonepe from '@/assets/bank-apps/phonepe.asset.json';
import gpay from '@/assets/bank-apps/gpay.asset.json';
import paytm from '@/assets/bank-apps/paytm.asset.json';
export const UPI_APPS = [
 { key:'phonepe_url', name:'PhonePe', logo:phonepe.url },
 { key:'gpay_url', name:'Google Pay', logo:gpay.url },
 { key:'paytm_url', name:'Paytm', logo:paytm.url },
 { key:'bhim_url', name:'BHIM', logo:null },
 { key:'intent_url', name:'Other UPI apps', logo:null },
] as const;
export function UpiAppLogo({name,logo}:{name:string;logo?:string|null}) { return logo ? <img src={logo} alt={name} className="h-8 w-16 object-contain"/> : <Smartphone aria-hidden className="h-7 w-7 text-primary"/>; }
export function UpiLogoRow() { return <div className="flex items-center justify-center gap-5 py-2">{UPI_APPS.slice(0,3).map(app=><UpiAppLogo key={app.key} name={app.name} logo={app.logo}/>)}</div>; }
export function BankSetupIllustration({security=false}:{security?:boolean}) { const Icon=security?ShieldCheck:Landmark;return <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-9 w-9" strokeWidth={1.7} aria-hidden/><span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground"><ShieldCheck className="h-3.5 w-3.5" aria-hidden/></span></div>; }
