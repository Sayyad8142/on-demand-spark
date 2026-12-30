import { Capacitor } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';
const SCHEMES = ['upi:','phonepe:','tez:','paytmmp:','bhim:'];
export function validBankUpiLink(url:string) { try { return url.length < 4096 && !/[\r\n]/.test(url) && SCHEMES.includes(new URL(url).protocol); } catch {return false;} }
/** Query exact provider links, never reconstruct payee data or open a package without its payment intent. */
export async function canLaunchBankUpi(url:string) { if (!validBankUpiLink(url) || !Capacitor.isNativePlatform()) return false;try {return (await AppLauncher.canOpenUrl({url})).value === true;} catch {return false;} }
export async function launchBankUpi(url:string) { if (!await canLaunchBankUpi(url)) return false;try {return (await AppLauncher.openUrl({url})).completed === true;} catch {return false;} }

export type BankUpiLaunchOutcome = 'opened' | 'not_opened' | 'unknown';
/** Only a proven pre-launch failure may release a launch lock. A thrown/timed-out open is uncertain. */
export async function launchBankUpiOutcome(url:string):Promise<BankUpiLaunchOutcome> {
 if(!Capacitor.isNativePlatform())return launchBankUpiInBrowser(url);
 if(!await canLaunchBankUpi(url))return 'not_opened';
 let timer:ReturnType<typeof setTimeout>|undefined;
 try {return await Promise.race([AppLauncher.openUrl({url}).then(r=>r.completed===true?'opened' as const:'not_opened' as const),new Promise<BankUpiLaunchOutcome>(resolve=>{timer=setTimeout(()=>resolve('unknown'),12000);})]);}
 catch{return 'unknown';}finally{if(timer)clearTimeout(timer);}
}
/** Website path: hand the exact link to the phone's own UPI chooser. Only a page that stayed visible and focused proves nothing opened. */
async function launchBankUpiInBrowser(url:string):Promise<BankUpiLaunchOutcome>{
 if(!validBankUpiLink(url)||typeof window==='undefined'||typeof document==='undefined')return 'not_opened';
 let left=false;const leave=()=>{if(document.visibilityState==='hidden'||!document.hasFocus())left=true;};
 document.addEventListener('visibilitychange',leave);window.addEventListener('blur',leave);window.addEventListener('pagehide',leave);
 try{window.location.assign(url);}catch{/* A refused scheme is settled by the visibility check below. */}
 await new Promise(resolve=>setTimeout(resolve,2500));leave();
 document.removeEventListener('visibilitychange',leave);window.removeEventListener('blur',leave);window.removeEventListener('pagehide',leave);
 return left?'unknown':'not_opened';
}
