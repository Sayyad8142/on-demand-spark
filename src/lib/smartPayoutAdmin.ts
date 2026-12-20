import { z } from 'zod';
import { parseSmartPayout, type SmartPayout, type SmartPlan, type SmartStatus } from './smartPayout';
/** Pure adapter for Admin's RPC. No transport, RPC invocation, SQL or financial authority. */
const timestamp = z.string().datetime({ offset: true });
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const count = z.number().int().nonnegative().max(1000000);
const classification = z.enum(['instant_upi','daily_upi','weekly_upi','daily_bank','payment_details_required']);
const state = z.enum(['queued','allocated','prepared','approval_pending','processing','paid','held','review','failed','reversed','settled_offline','delayed','unknown']);
const member = z.object({ booking_id: z.string().min(1), amount_paise: money, classification });
const page = z.object({ next_cursor: z.string().min(1).nullable() });
/** Additive fields marked in the handoff are NOT present in the supplied Admin candidate. */
export const adminSmartContractSchema = z.object({
  policy_version: z.literal('smart_booking_v2'), contract_version: z.literal('worker-smart-payout-v2.1'),
  worker_id: z.string().min(1), revision: z.string().min(1), response_expires_at: timestamp, server_timestamp: timestamp,
  feature_active: z.boolean(), upi_active: z.boolean(), upi_collection_authorized: z.boolean(),
  payment_method: z.enum(['upi','bank','none']), current_payout_plan: classification,
  lifetime_eligible_booking_count: count, history_certified: z.boolean(),
  instant_booking_opportunities_used: count.max(3), instant_booking_opportunities_remaining: count.max(3), daily_stage_booking_opportunities_remaining: count.max(7),
  actual_successful_payout_count: count, pending_payment_count: count,
  earnings_by_settlement_classification: z.record(classification, money),
  financial_summary: z.object({ pending_paise: money, processing_paise: money, paid_paise: money, held_paise: money }),
  next_processing_timestamp: timestamp.nullable(), payment_status: state,
  bank_status: z.object({ ocr_scanned:z.boolean(), format_validated:z.boolean(), document_submitted:z.boolean(), document_accepted:z.boolean(), ownership_accepted:z.boolean(), beneficiary_registered:z.boolean(), bank_eligible:z.boolean(), review_pending:z.boolean(), correction_required:z.boolean() }),
  upi_status: z.enum(['inactive','checking','accepted','correction']),
  worker_action_required:z.enum(['submit_payment_details','complete_bank_review','submit_passbook','contact_support']).nullable(), hold_reason:z.string().max(120).nullable(), message_key:z.string(),
  passbook_grace: z.object({ approved:z.boolean(), deadline:timestamp.nullable() }),
  settlement_obligations:z.array(z.object({ id:z.string(), classification, amount_paise:money, payout_status:state, eligible:z.boolean(), expected_processing_at:timestamp.nullable() })),
  booking_earnings:z.array(z.object({ booking_id:z.string(), ordinal:count, completed_at:timestamp, amount_paise:money, classification, expected_processing_at:timestamp.nullable(), payout_status:state, hold_reason:z.string().nullable() })),
  payment_history:z.array(z.object({ id:z.string(), status:state, amount_paise:money, method:z.enum(['upi','cashfree_neft','manual']), created_at:timestamp, cycle_at:timestamp.nullable(), provider_reference:z.string().nullable(), utr:z.string().nullable(), included_bookings:z.array(member).min(1) })),
  pagination:z.object({ bookings:page, payments:page }),
  notification_events:z.array(z.object({ event_id:z.string().min(1), message_key:z.enum(['advance','first','last','daily_entered','approaching_weekly','weekly_entered','soon','bank_activated','grace_reminder','approval_pending','processing','paid','failed','returned']), remaining:count.nullable(), occurred_at:timestamp })),
});
export type AdminSmartContract = z.infer<typeof adminSmartContractSchema>;
const planMap: Record<AdminSmartContract['current_payout_plan'],SmartPlan> = {instant_upi:'upi_instant',daily_upi:'upi_daily',weekly_upi:'upi_weekly',daily_bank:'bank_daily',payment_details_required:'unavailable'};
const statusMap: Record<z.infer<typeof state>,SmartStatus> = {queued:'scheduled',allocated:'processing',prepared:'processing',approval_pending:'approval_pending',processing:'processing',paid:'paid',held:'held',review:'review',failed:'failed',reversed:'returned',settled_offline:'manually_settled',delayed:'delayed',unknown:'unknown'};
export type ContractResult = {kind:'ready'; data:SmartPayout; raw:AdminSmartContract} | {kind:'fallback';reason:'missing'|'inactive'|'incompatible'|'expired'|'account_mismatch'|'uncertified'};
export function adaptAdminSmartContract(raw: unknown, sessionWorker: string, elapsedMs = 0): ContractResult {
  if (!raw) return {kind:'fallback',reason:'missing'};
  if (typeof raw === 'object' && 'feature_active' in raw && raw.feature_active === false) return {kind:'fallback',reason:'inactive'};
  const parsed = adminSmartContractSchema.safeParse(raw);
  if (!parsed.success) return {kind:'fallback',reason:'incompatible'};
  const a = parsed.data;
  if (a.worker_id !== sessionWorker) return {kind:'fallback',reason:'account_mismatch'};
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || Date.parse(a.response_expires_at) <= Date.parse(a.server_timestamp)+elapsedMs) return {kind:'fallback',reason:'expired'};
  if (!a.history_certified) return {kind:'fallback',reason:'uncertified'};
  if (a.upi_collection_authorized && !a.upi_active) return {kind:'fallback',reason:'incompatible'};
  const bank = a.bank_status;
  if (bank.bank_eligible && !((bank.document_accepted || a.passbook_grace.approved && a.passbook_grace.deadline) && bank.ownership_accepted && bank.beneficiary_registered)) return {kind:'fallback',reason:'incompatible'};
  if (a.instant_booking_opportunities_used + a.instant_booking_opportunities_remaining !== 3) return {kind:'fallback',reason:'incompatible'};
  const obligations = a.settlement_obligations.map(o=>({id:o.id,plan:planMap[o.classification],amount_paise:o.amount_paise,status:statusMap[o.payout_status],eligible:o.eligible,next_processing_at:o.expected_processing_at}));
  const earliest = obligations.filter(o=>o.eligible&&o.status==='scheduled'&&o.next_processing_at).map(o=>o.next_processing_at!).sort((x,y)=>Date.parse(x)-Date.parse(y))[0]??null;
  if (earliest !== a.next_processing_timestamp || new Set(obligations.map(o=>o.id)).size!==obligations.length) return {kind:'fallback',reason:'incompatible'};
  if (new Set(a.notification_events.map(e=>e.event_id)).size!==a.notification_events.length) return {kind:'fallback',reason:'incompatible'};
  try {
    const data = parseSmartPayout({ contract:'smart-payout-proposal-v1',account_key:a.worker_id,revision:a.revision,server_now:a.server_timestamp,valid_until:a.response_expires_at,
      method:a.payment_method,plan:planMap[a.current_payout_plan],eligible_completed_bookings:a.lifetime_eligible_booking_count,instant_opportunities_remaining:a.instant_booking_opportunities_remaining,bookings_before_weekly:a.daily_stage_booking_opportunities_remaining,
      bank_status:bank.bank_eligible?'accepted':bank.correction_required?'correction':bank.review_pending?'checking':'not_added',passbook_status:bank.document_accepted?'accepted':bank.document_submitted?'checking':'missing',bank_daily_eligible:bank.bank_eligible,
      upi_collection_authorized:a.upi_collection_authorized,upi_status:a.upi_status,payment_status:statusMap[a.payment_status],...a.financial_summary,next_processing_at:a.next_processing_timestamp,
      bookings:a.booking_earnings.map(b=>({id:b.booking_id,completed_at:b.completed_at,earnings_paise:b.amount_paise,plan:planMap[b.classification],status:statusMap[b.payout_status],next_processing_at:b.expected_processing_at})),
      payments:a.payment_history.map(p=>({id:p.id,amount_paise:p.amount_paise,at:p.created_at,method:p.method,plan:planMap[p.included_bookings[0].classification],status:statusMap[p.status],reference:p.utr??p.provider_reference,booking_ids:p.included_bookings.map(b=>b.booking_id),included_bookings:p.included_bookings.map(b=>({id:b.booking_id,amount_paise:b.amount_paise,plan:planMap[b.classification]}))})),
      obligations,grace:a.passbook_grace,worker_action:a.worker_action_required,hold_reason:a.hold_reason,
      notifications:a.notification_events.map(e=>({id:e.event_id,key:e.message_key,remaining:e.remaining,at:e.occurred_at})),pagination:{bookings_next:a.pagination.bookings.next_cursor,payments_next:a.pagination.payments.next_cursor},
    }, sessionWorker);
    return {kind:'ready',data,raw:a};
  } catch { return {kind:'fallback',reason:'incompatible'}; }
}
/** Immutable snapshot pagination. A new revision or account must restart, never append. */
export function mergeAdminSmartPages(first: AdminSmartContract, next: AdminSmartContract, sessionWorker:string): ContractResult {
  const a=adaptAdminSmartContract(first,sessionWorker), b=adaptAdminSmartContract(next,sessionWorker);
  if(a.kind!=='ready') return a; if(b.kind!=='ready') return b;
  if(first.revision!==next.revision || first.server_timestamp!==next.server_timestamp || first.response_expires_at!==next.response_expires_at || JSON.stringify({...first,booking_earnings:[],payment_history:[],pagination:null})!==JSON.stringify({...next,booking_earnings:[],payment_history:[],pagination:null})) return {kind:'fallback',reason:'incompatible'};
  const merged={...first,booking_earnings:[...first.booking_earnings,...next.booking_earnings],payment_history:[...first.payment_history,...next.payment_history],pagination:next.pagination};
  return adaptAdminSmartContract(merged,sessionWorker);
}
