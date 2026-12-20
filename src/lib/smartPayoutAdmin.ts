import { sharedFinancialSchema, validateFinancialContract, type SharedFinancialContract } from './smartPayoutPhase2';
import type { SmartPayout, SmartStatus } from './smartPayout';
/** Exact Admin-authored response definition; there is no Worker proposal schema. */
export const adminSmartContractSchema=sharedFinancialSchema;
export type AdminSmartContract=SharedFinancialContract;
export type ContractResult={kind:'ready';data:SmartPayout;raw:AdminSmartContract}|{kind:'fallback';reason:'missing'|'inactive'|'incompatible'|'expired'|'account_mismatch'};
const statusMap:Record<string,SmartStatus>={pending:'scheduled',prepared:'scheduled',pending_approval:'approval_pending',processing:'processing',paid:'paid',held:'held',returned:'returned',manually_settled:'manually_settled',reconciliation_pending:'reconciliation_pending',unknown:'unknown',failed:'failed',cancelled_unsent:'cancelled_unsent'};
/** Projection only, after shared validation. Preserves original plans and distinct actual routes. */
export function smartPayoutDisplay(a:AdminSmartContract):SmartPayout {
 const upi=a.methods.find(m=>m.method==='upi');
 return {account_key:a.account_key,revision:a.revision,server_now:a.server_now,valid_until:a.valid_until,method:a.method,plan:a.plan,
 eligible_completed_bookings:a.eligible_completed_bookings,instant_opportunities_remaining:a.instant_opportunities_remaining,bookings_before_weekly:a.bookings_before_weekly,
 bank_status:a.bank_status,passbook_status:a.passbook_status,bank_daily_eligible:a.bank_daily_eligible,upi_status:upi?.status??'inactive',
 feature_authorized:a.feature_authorized,upi_collection_authorized:a.upi_collection_authorized,upi_execution_authorized:a.upi_execution_authorized,
 payment_status:statusMap[a.payment_status],pending_paise:a.summary.pending_paise,processing_paise:a.summary.processing_paise,paid_paise:a.summary.paid_paise,held_paise:a.summary.held_paise,returned_paise:a.summary.returned_paise,manually_settled_paise:a.summary.manually_settled_paise,reconciliation_pending_paise:a.summary.reconciliation_pending_paise,recorded_total_paise:a.summary.recorded_total_paise,next_processing_at:a.next_processing_at,approved_retry_at:a.approved_retry_at,
 bookings:a.bookings.map(b=>({id:b.id,obligation_id:b.obligation_id,completed_at:b.completed_at,earnings_paise:b.earnings_paise,plan:b.plan,settlement_route:b.settlement_route,status:statusMap[b.status],next_processing_at:b.next_processing_at,approved_retry_at:b.approved_retry_at})),
 payments:[...a.payments].sort((x,y)=>Date.parse(y.at)-Date.parse(x.at)||y.id.localeCompare(x.id)).map(p=>({id:p.id,amount_paise:p.amount_paise,at:p.at,method:p.method,status:statusMap[p.status],reference:null,
 plan:a.bookings.find(b=>b.obligation_id===p.membership[0].obligation_id)?.plan??'unavailable',booking_ids:p.membership.map(m=>m.booking_id),
 included_bookings:p.membership.map(m=>({id:m.booking_id,obligation_id:m.obligation_id,amount_paise:m.amount_paise,active:m.active,plan:a.bookings.find(b=>b.obligation_id===m.obligation_id)?.plan??null}))})),
 obligations:a.bookings.map(b=>({id:b.obligation_id,plan:b.settlement_route,original_plan:b.plan,amount_paise:b.earnings_paise,status:statusMap[b.status],eligible:a.feature_authorized&&(b.settlement_route==='bank_daily'||a.upi_execution_authorized),next_processing_at:b.next_processing_at})),
 reason_code:a.reason_code,worker_action:a.action_code==='none'?null:a.action_code,hold_reason:a.reason_code==='none'?null:a.reason_code,
 pagination:{bookings_next:a.booking_page.next_cursor,payments_next:a.payment_page.next_cursor}};
}
export function validateAdminSnapshot(raw:unknown,accountKey:string,elapsedMs=0):AdminSmartContract {
 const a=validateFinancialContract(raw,accountKey);
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||Date.parse(a.valid_until)<=Date.parse(a.server_now)+elapsedMs) throw new Error('expired');
 return a;
}
export function adaptAdminSmartContract(raw:unknown,accountKey:string,elapsedMs=0):ContractResult {
 if(!raw) return {kind:'fallback',reason:'missing'};
 try {const a=validateAdminSnapshot(raw,accountKey,elapsedMs);
  if(!a.feature_authorized) return {kind:'fallback',reason:'inactive'};
  return {kind:'ready',data:smartPayoutDisplay(a),raw:a};
 }catch(e){const reason=e instanceof Error?e.message:'';return {kind:'fallback',reason:reason==='expired'?'expired':reason==='account_mismatch'?'account_mismatch':'incompatible'};}
}
/** Independent keyset pages; changing revision or session discards the entire snapshot. */
export function mergeAdminSmartPages(first:AdminSmartContract,next:AdminSmartContract,accountKey:string,elapsedMs=0):AdminSmartContract {
 validateAdminSnapshot(first,accountKey,elapsedMs);validateAdminSnapshot(next,accountKey,elapsedMs);
 const global=(c:AdminSmartContract)=>JSON.stringify({...c,bookings:[],payments:[],booking_page:{...c.booking_page,next_cursor:null},payment_page:{...c.payment_page,next_cursor:null},server_now:null,valid_until:null});
 if(first.revision!==next.revision||global(first)!==global(next)) throw new Error('snapshot_changed');
 const merged={...next,bookings:[...first.bookings,...next.bookings],payments:[...first.payments,...next.payments]};
 if(merged.bookings.length>merged.booking_page.total_records||merged.payments.length>merged.payment_page.total_records) throw new Error('page_overflow');
 return validateAdminSnapshot(merged,accountKey,elapsedMs);
}
/** Memory-only first-response account binding. Caller supplies the verified session identity, never worker ID. */
export class SmartContractSession {
 private session:string|null=null;
 private accountKey:string|null=null;
 begin(session:string|null){if(this.session!==session){this.session=session;this.accountKey=null;}}
 read(raw:unknown,initiatingSession:string,elapsedMs=0):AdminSmartContract {
  if(!this.session||this.session!==initiatingSession)throw new Error('stale_session');
  const parsed=sharedFinancialSchema.parse(raw);
  const response=validateAdminSnapshot(parsed,this.accountKey??parsed.account_key,elapsedMs);
  this.accountKey=response.account_key;
  return response;
 }
 clear(){this.begin(null);}
}
