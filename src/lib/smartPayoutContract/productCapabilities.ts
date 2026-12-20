import { z } from 'zod-smart-payout';
import { sharedFinancialSchema, validateFinancialContract } from '../smartPayoutPhase2';
const time=z.string().datetime({offset:true});
export const capability='worker-product-fields-v1' as const;
export const productFieldsSchema=z.object({
 references:z.array(z.object({payment_id:z.string().uuid(),kind:z.enum(['utr','provider_reference']),value:z.string().min(1).max(128),verified_at:time}).strict()),
 grace:z.object({status:z.enum(['not_approved','not_applicable','active','expired_review','resolved']),deadline:time.nullable(),reminder_days:z.array(z.number().int().min(0).max(30)),approval_revision:z.string().nullable()}).strict(),
 notifications:z.array(z.object({event_id:z.string().uuid(),dedupe_id:z.string().min(1).max(128),account_key:z.string().min(32),data_revision:z.string(),kind:z.enum(['plan_changed','payment_approval_pending','payment_processing','payment_paid','payment_failed','payment_returned','bank_accepted','grace_reminder']),localization_key:z.enum(['smart.plan_changed','smart.payment_approval_pending','smart.payment_processing','smart.payment_paid','smart.payment_failed','smart.payment_returned','smart.bank_accepted','smart.grace_reminder']),at:time,expires_at:time,delivery_authorized:z.boolean(),parameters:z.object({amount_paise:z.number().int().nonnegative().optional(),remaining_days:z.number().int().nonnegative().optional()}).strict()}).strict()),
}).strict();
export const negotiatedFinancialSchema=sharedFinancialSchema.extend({capabilities:z.tuple([z.literal(capability)]),product_fields:productFieldsSchema}).strict();
/** Explicit opt-in only. Base parser stays byte-identical. No RPC/transport is invoked here. */
export function validateNegotiatedFinancial(raw:unknown,accountKey:string,requested:string[]){
 if(!requested.includes(capability))return validateFinancialContract(raw,accountKey);
 const c=negotiatedFinancialSchema.parse(raw);
 const {capabilities,product_fields,...base}=c;validateFinancialContract(base,accountKey);
 const g=product_fields.grace;
 if(['active','expired_review'].includes(g.status)){
  if(!g.deadline||!g.approval_revision)throw new Error('unapproved_grace');
  if((Date.parse(g.deadline)>Date.parse(c.server_now))!==(g.status==='active'))throw new Error('invalid_grace_time');
 }else if(g.deadline||g.reminder_days.length)throw new Error('unexpected_grace_timer');
 if(g.status==='not_approved'&&g.approval_revision)throw new Error('unexpected_grace_approval');
 const ids=new Set<string>();
 for(const r of product_fields.references){
  const p=c.payments.find(p=>p.id===r.payment_id);
  if(!p||p.status!=='paid'||p.method==='manual'||Date.parse(r.verified_at)>Date.parse(c.server_now))throw new Error('unverified_reference');
  if(ids.has(r.payment_id))throw new Error('duplicate_reference');ids.add(r.payment_id);
 }
 const notices=new Set<string>();
 for(const n of product_fields.notifications){
  if(n.account_key!==accountKey||n.data_revision!==c.revision)throw new Error('notification_binding');
  if(n.localization_key!==`smart.${n.kind}`||Date.parse(n.expires_at)<=Date.parse(n.at)||Date.parse(n.at)>Date.parse(c.server_now))throw new Error('invalid_notification');
  if(notices.has(n.dedupe_id))throw new Error('duplicate_notification');notices.add(n.dedupe_id);
  if(n.delivery_authorized)throw new Error('notification_activation_not_approved');
 }
 return c;
}
// Type-only consumer convenience; the Admin schema and semantic checks above are unchanged.
export type ProductFields = z.infer<typeof productFieldsSchema>;
