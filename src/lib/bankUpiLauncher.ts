import { Capacitor } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';
const SCHEMES = ['upi:','phonepe:','tez:','paytmmp:','bhim:'];
export function validBankUpiLink(url:string) { try { return url.length < 4096 && !/[\r\n]/.test(url) && SCHEMES.includes(new URL(url).protocol); } catch {return false;} }
/** Query exact provider links, never reconstruct payee data or open a package without its payment intent. */
export async function canLaunchBankUpi(url:string) { if (!validBankUpiLink(url) || !Capacitor.isNativePlatform()) return false;try {return (await AppLauncher.canOpenUrl({url})).value === true;} catch {return false;} }
export async function launchBankUpi(url:string) { if (!await canLaunchBankUpi(url)) return false;try {return (await AppLauncher.openUrl({url})).completed === true;} catch {return false;} }
