import { adminPreviewContext } from './smartPayoutFixtures';
import type { SmartPayout } from './smartPayout';
import type { ProductFields } from './smartPayoutContract/productCapabilities';
/** Independent release intent, never backend authorization or a financial schema. */
export const smartReleaseConfigurations = {
 cashfree: { productionEnabled: false, upiRequired: false, bankRegistration: true, label: 'Plan A · Cashfree bank only' },
 upi: { productionEnabled: false, upiRequired: true, bankRegistration: true, label: 'Plan B · UPI stages + bank upgrade' },
} as const;
export type SmartRelease = keyof typeof smartReleaseConfigurations;
export function releaseSupports(s: SmartPayout, release: SmartRelease) {
 return release !== 'cashfree' || s.method === 'none' || s.method === 'bank' && s.plan === 'bank_daily' && s.bank_daily_eligible && s.feature_authorized;
}
/** Sidecar display only: no grace affects eligibility, money, or work. */
export function previewGrace(scenario: string, serverNow: string, elapsedMs: number, products?: ProductFields) {
 if(products){
  const g=products.grace;
  if(g.status==='not_approved')return {kind:'unavailable' as const};
  if(g.status==='not_applicable'||g.status==='resolved')return {kind:g.status};
  const remaining=Date.parse(g.deadline!)-Date.parse(serverNow)-elapsedMs;
  return {kind:remaining>0?'remaining' as const:'due' as const,deadline:g.deadline!,days:Math.max(0,Math.ceil(remaining/86400000))};
 }
 if (scenario !== 'active:grace_approved_preview') return { kind: 'unavailable' as const };
 const g=adminPreviewContext.grace_approved_preview.proposed_grace;
 const remaining=Date.parse(g.deadline)-Date.parse(serverNow)-elapsedMs;
 return { kind: remaining > 0 ? 'remaining' as const : 'due' as const, deadline:g.deadline, days:Math.max(0,Math.ceil(remaining/86400000)) };
}
/** Validated page-local capability messages; never native delivery, speech or payment authority. */
export function previewProductNotices(products: ProductFields, accountKey: string, revision: string, serverNow: string, elapsedMs: number) {
 const now=Date.parse(serverNow)+elapsedMs;const seen=new Set<string>();
 return products.notifications.filter(n=>{
  if(n.account_key!==accountKey||n.data_revision!==revision||n.delivery_authorized||Date.parse(n.at)>now||Date.parse(n.expires_at)<=now||seen.has(n.dedupe_id))return false;
  seen.add(n.dedupe_id);return true;
 });
}
export function previewNotices(accountKey: string, serverNow: string, elapsedMs: number) {
 const seen=new Set<string>(); const now=Date.parse(serverNow)+elapsedMs;
 return [...adminPreviewContext.notification_events].sort((a,b)=>a.sequence-b.sequence).filter(n=>{
  if(n.account_key!==accountKey || Date.parse(n.at)>now || Date.parse(n.expires_at)<=now || seen.has(n.id))return false;
  seen.add(n.id);return true;
 });
}
