import { beforeEach, describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn(),auth:{getSession:vi.fn()} } }));
import { bankStatusFor, canSubmitBank, parseBankDetails, parseSubmitBankResponse, submitMyBankDetails, readMyBankDetails } from "../bankSelfService";
import { supabase } from "@/integrations/supabase/client";

const raw = { status: "not_submitted", can_edit: true, restricts_work: false, bank_submission_contract:"worker-bank-submission-v1",beneficiary_creation_on_save:false,ownership_verification_on_save:false };
const bank = { holder: "Asha", account: "123456789", confirmation: "123456789", ifsc: "hdfc0001234", bankName: "HDFC" };
beforeEach(()=>{vi.mocked(supabase.auth.getSession).mockResolvedValue({data:{session:{user:{id:'synthetic-worker'},access_token:'synthetic-token'}},error:null} as never);});
describe("deployed Admin bank contract", () => {
  it("not submitted allows manual entry", () => {
    const d = parseBankDetails(raw); expect(bankStatusFor(d)).toBe("none"); expect(canSubmitBank(d)).toBe(true);
  });
  it("legacy verification status does not override server can_edit", () => {
    const d = parseBankDetails({ ...raw, status: "verified" }); expect(bankStatusFor(d)).toBe("verified"); expect(canSubmitBank(d)).toBe(true);
  });
  it("pending respects the server editing permission", () => {
    expect(canSubmitBank(parseBankDetails({ ...raw, status: "pending", can_edit: true }))).toBe(true);
    expect(canSubmitBank(parseBankDetails({ ...raw, status: "pending", can_edit: false }))).toBe(false);
  });
  it("registered unverified accounts remain editable when the updated server permits it", () => {
    const d = parseBankDetails({ ...raw, status: "pending", bank_setup_status: "registered", payout_registration: "registered", can_edit: true });
    expect(d?.setup).toBe("registered");
    expect(canSubmitBank(d)).toBe(true);
  });
  it("failed verification permits corrections only when can_edit is true", () => {
    expect(canSubmitBank(parseBankDetails({ ...raw, status: "verification_failed", can_edit: true }))).toBe(true);
    expect(canSubmitBank(parseBankDetails({ ...raw, status: "verification_failed", can_edit: false }))).toBe(false);
  });
  it("retains Admin rejection reason but never full account number or unknown fields", () => {
    const d = parseBankDetails({ ...raw, status: "verification_failed", failure_reason: "Incorrect IFSC", account_number_masked: "123456789012", account_number: "123456789012" });
    expect(d?.failureReason).toBe("Incorrect IFSC"); expect(d?.accountNumberMasked).toBeNull(); expect(d).not.toHaveProperty("account_number");
    expect(parseBankDetails({ ...raw, account_number_masked: "XXXX9012" })?.accountNumberMasked).toBe("XXXX9012");
  });
  it("unknown status or absent edit permission never opens a form", () => {
    expect(parseBankDetails({ status: "pending" })).toBeNull(); expect(parseBankDetails({ ...raw, status: "new_status" })).toBeNull(); expect(canSubmitBank(null)).toBe(false);
  });
  it("reads only the parameterless own-bank RPC", async () => {
    const call = vi.fn().mockResolvedValue({ data: raw, error: null });
    expect(await readMyBankDetails(call)).toEqual(parseBankDetails(raw)); expect(call).toHaveBeenCalledWith("get_my_bank_details");
  });
  it("double taps send once with the exact deployed submit parameter names", async () => {
    const call = vi.fn().mockResolvedValueOnce({data:raw,error:null}).mockResolvedValue({ data: { success: true, outcome: "submitted", bank: raw }, error: null });
    const [a, b] = await Promise.all([submitMyBankDetails(bank, call), submitMyBankDetails(bank, call)]);
    expect(a).toEqual({ ok: true, outcome: "submitted", bank: parseBankDetails(raw) }); expect(b).toEqual(a);
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenCalledWith("submit_my_bank_details", { p_account_holder_name: "Asha", p_account_number: "123456789", p_account_number_confirm: "123456789", p_ifsc: "HDFC0001234", p_bank_name: "HDFC" });
  });
  it("unchanged duplicate is a server-confirmed success without inventing verification", () => {
    expect(parseSubmitBankResponse({ success: true, outcome: "unchanged", bank: { ...raw, status: "pending" } }, null)).toMatchObject({ ok: true, outcome: "unchanged", bank: { status: "pending" } });
  });
  it.each(["account_holder_required", "invalid_account", "account_mismatch", "invalid_ifsc", "bank_name_required", "verified_account_locked", "bank_blocked", "same_details_as_failed", "too_many_attempts", "worker_not_found", "not_signed_in"])("handles deployed validation error %s without success", (error) => {
    expect(parseSubmitBankResponse({ error }, null)).toMatchObject({ ok: false, error });
  });
  it("five-per-24-hour server limit never retries or marks submitted", async () => {
    const call = vi.fn().mockResolvedValueOnce({data:raw,error:null}).mockResolvedValue({ data: { error: "too_many_attempts" }, error: null });
    expect(await submitMyBankDetails(bank, call)).toMatchObject({ ok: false, error: "too_many_attempts" }); expect(call).toHaveBeenCalledTimes(2);
  });
  it("legacy ok answer and unknown outcome cannot authorize success", () => {
    expect(parseSubmitBankResponse({ ok: true }, null)).toMatchObject({ ok: false });
    expect(parseSubmitBankResponse({ success: true, outcome: "new" }, null)).toMatchObject({ ok: false });
  });
  it("default transport pins the initiating token on capability and submission requests", async () => {
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(raw))).mockResolvedValueOnce(new Response(JSON.stringify({success:true,outcome:'submitted',bank:raw})));
    vi.stubGlobal('fetch',fetcher);
    try{expect(await submitMyBankDetails(bank,undefined,'synthetic-worker')).toMatchObject({ok:true});expect(fetcher).toHaveBeenCalledTimes(2);for(const [,options] of fetcher.mock.calls)expect(options.headers.Authorization).toBe('Bearer synthetic-token');}finally{vi.unstubAllGlobals();}
  });
});

describe('final no-verification bank submission capability',()=>{
 it.each([{bank_submission_contract:undefined},{beneficiary_creation_on_save:true},{ownership_verification_on_save:true}])('never submits to an unsafe or legacy operation %j',async change=>{const call=vi.fn(async()=>({data:{...raw,...change},error:null}));expect(await submitMyBankDetails(bank,call)).toMatchObject({ok:false,error:'unavailable'});expect(call).toHaveBeenCalledTimes(1);expect(call).toHaveBeenCalledWith('get_my_bank_details');});
 it('supports new unverified status without inventing ownership verification',()=>{expect(parseBankDetails({...raw,bank_submission_status:'submitted_unverified',status:'verified'})?.status).toBe('pending');});
 it('synthetic bank replies never become a successful save',()=>{expect(parseBankDetails({...raw,simulated:true})).toBeNull();expect(parseSubmitBankResponse({success:true,outcome:'submitted',simulated:true,bank:raw},null)).toMatchObject({ok:false});});
});

describe('account-bound bank writes',()=>{
 it('refuses A input before any RPC after a switch to B',async()=>{expect(await submitMyBankDetails(bank,vi.fn(),'other-worker')).toMatchObject({ok:false,error:'not_signed_in'});});
 it('raised Admin validation errors are allowlisted without exposing raw error text',async()=>{const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(raw))).mockResolvedValueOnce(new Response(JSON.stringify({message:'bank_blocked private server context'}),{status:409}));vi.stubGlobal('fetch',fetcher);try{expect(await submitMyBankDetails(bank,undefined,'synthetic-worker')).toEqual({ok:false,error:'bank_blocked'});}finally{vi.unstubAllGlobals();}});
 it('switch during capability read cannot submit or return success',async()=>{const rpc=vi.fn(async()=>{vi.mocked(supabase.auth.getSession).mockResolvedValue({data:{session:{user:{id:'B'},access_token:'B-token'}},error:null} as never);return {data:raw,error:null};});expect(await submitMyBankDetails(bank,rpc,'synthetic-worker')).toMatchObject({ok:false,error:'not_signed_in'});expect(rpc).toHaveBeenCalledTimes(1);});
 it('different accounts never receive one another pending save promise',async()=>{let release!:(v:unknown)=>void;const a=vi.fn().mockImplementationOnce(()=>new Promise(r=>{release=r;})).mockResolvedValue({data:{success:true,outcome:'submitted',bank:raw},error:null});const pending=submitMyBankDetails(bank,a,'synthetic-worker');await vi.waitFor(()=>expect(a).toHaveBeenCalledOnce());vi.mocked(supabase.auth.getSession).mockResolvedValue({data:{session:{user:{id:'B'},access_token:'B-token'}},error:null} as never);const b=vi.fn().mockResolvedValueOnce({data:raw,error:null}).mockResolvedValue({data:{success:true,outcome:'submitted',bank:raw},error:null});expect(await submitMyBankDetails(bank,b,'B')).toMatchObject({ok:true});release({data:raw,error:null});expect(await pending).toMatchObject({ok:false,error:'not_signed_in'});expect(a).toHaveBeenCalledTimes(1);expect(b).toHaveBeenCalledTimes(2);});
 it('switch after submission discards late success',async()=>{const call=vi.fn().mockResolvedValueOnce({data:raw,error:null}).mockImplementationOnce(async()=>{vi.mocked(supabase.auth.getSession).mockResolvedValue({data:{session:{user:{id:'B'},access_token:'B-token'}},error:null} as never);return {data:{success:true,outcome:'submitted',bank:raw},error:null};});expect(await submitMyBankDetails(bank,call,'synthetic-worker')).toMatchObject({ok:false,error:'not_signed_in'});});
});
