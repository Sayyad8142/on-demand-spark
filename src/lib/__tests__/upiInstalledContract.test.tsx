import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';
import { normalizeUpi, validOptionalUpi, parsePayoutOnboardingConfig, readPayoutOnboardingConfig, explicitUpiConfirmation, saveOwnPayoutUpi, holdSignupUpi, peekSignupUpi, clearSignupUpi, showTemporaryUpiNotice, UPI_HOLD_MESSAGE, missingSignupPayoutInput, type PayoutOnboardingConfig } from '../upiOnboarding';
import { registerWorkerV2, holdSignupBank, peekSignupBank } from '../bankOnboarding';
import { clearAccountBrowserData } from '../accountDataCleanup';
import { TemporaryUpiHoldNotice } from '@/components/payouts/TemporaryUpiHoldNotice';
import { UpiDetailsEditor } from '@/components/payouts/UpiDetailsEditor';
import { UPI_HOLD_TRANSLATIONS } from '@/i18n/upiOnboardingMessages';
import i18n, { loadAllWorkerLanguages } from '@/i18n/config';

const h = vi.hoisted(() => ({ account: 'account-a', config: { collect_worker_upi: true, bank_required: false, execution_enabled: false, message: 'RazorpayX service renewal pending' } as PayoutOnboardingConfig | null, save: vi.fn(), voice: vi.fn() }));
vi.mock('@/hooks/usePayoutOnboardingConfig', () => ({ usePayoutOnboardingConfig: () => ({ data: h.config }) }));
vi.mock('@/hooks/usePayoutHoldVoice', () => ({ usePayoutHoldVoice: (...args: unknown[]) => { h.voice(...args); return { state: 'idle', toggle: vi.fn(), message: null }; } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => h.save(...args), auth: { getSession: async () => ({ data: { session: { user: { id: h.account, phone: '919876543210' } } }, error: null }) } } }));
const config: PayoutOnboardingConfig = { collect_worker_upi: true, bank_required: false, execution_enabled: false, message: 'RazorpayX service renewal pending' };
const identity = () => Promise.resolve({ id: 'account-a', phone: '919876543210' });
const base = { fullName: ' Asha ', phone: '9876543210', services: ['maid'], community: 'phf', bank: null, accountId: 'account-a' };
const bank = { holder: 'Asha', account: '001234567890', confirmation: '001234567890', ifsc: 'hdfc0001234', bankName: 'HDFC' };
const success = { ok: true, worker_id: 'worker-a', approval_status: 'pending_approval', bank_details_provided: false };
const saveSuccess = { ok: true, upi_saved: true, execution_enabled: false, message: config.message };
const reader = (c: unknown = config, saved: unknown = saveSuccess) => vi.fn(async (name: string) => ({ data: name === 'get_worker_payout_onboarding_config' ? c : name === 'register_worker_v2' ? success : saved, error: null }));
beforeEach(async () => { h.account = 'account-a'; h.config = config; h.save.mockReset(); clearSignupUpi(); await i18n.changeLanguage('en'); });

describe('installed optional UPI registration contract', () => {
  it('refresh asks for missing private UPI rather than silently registering without it', () => expect(missingSignupPayoutInput({ upiRequested: true }, false, false)).toBe('upi'));
  it('refresh asks for missing private bank rather than silently discarding it', () => expect(missingSignupPayoutInput({ bankRequested: true }, false, false)).toBe('bank'));
  it('intentional Skip needs no private input', () => expect(missingSignupPayoutInput({}, false, false)).toBeNull());
  it('present requested details can continue', () => expect(missingSignupPayoutInput({ upiRequested: true, bankRequested: true }, true, true)).toBeNull());
  for (const value of ['', ' ', 'asha@bank', '  ASHA.RAO@BANK  ', 'a_1-x@ab.cd']) it(`accepts valid or skipped input ${JSON.stringify(value)}`, () => expect(validOptionalUpi(value)).toBe(true));
  for (const value of ['a@bank', 'asha@b', 'wrong', '@bank', 'asha bank@bank', 'asha@@bank', 'asha@bank!', 'a'.repeat(129)+'@bank']) it(`rejects invalid syntax ${value.slice(0,20)}`, () => expect(validOptionalUpi(value)).toBe(false));
  it('normalizes input exactly', () => expect(normalizeUpi(' ASHA@BANK ')).toBe('asha@bank'));
  it('UPI-only registration sends all bank fields NULL and exact UPI, then explicit save only', async () => {
    const call = reader(); const registered = await registerWorkerV2({ ...base, upiId: ' ASHA@BANK ' }, call, identity);
    expect(registered).toMatchObject({ ok: true, approvalStatus: 'pending_approval', bankDetailsProvided: false });
    expect(call).toHaveBeenCalledWith('register_worker_v2', { p_full_name: 'Asha', p_phone: '+919876543210', p_account_holder: null, p_account_number: null, p_confirm_account_number: null, p_ifsc: null, p_bank_name: null, p_service_types: ['maid'], p_community: 'phf', p_upi_id: 'asha@bank' });
    expect(await saveOwnPayoutUpi(' ASHA@BANK ', 'account-a', call, identity)).toEqual({ confirmed: true });
    expect(call.mock.calls.filter(([name]) => name === 'register_worker_v2')).toHaveLength(1);
    expect(call).toHaveBeenCalledWith('save_my_payout_upi', { p_upi_id: 'asha@bank' });
  });
  it('bank plus UPI preserves bank parameters and approval', async () => {
    const call = reader(); await registerWorkerV2({ ...base, bank, upiId: 'asha@bank' }, call, identity);
    expect(call).toHaveBeenCalledWith('register_worker_v2', expect.objectContaining({ p_account_number: '001234567890', p_ifsc: 'HDFC0001234', p_upi_id: 'asha@bank' }));
  });
  for (const upiId of ['', undefined, '  ']) it(`bank-only/Skip ${String(upiId)} never calls UPI writer or requires permission`, async () => {
    const call = reader(); expect(await registerWorkerV2({ ...base, bank, upiId }, call, identity)).toMatchObject({ ok: true });
    expect(call).toHaveBeenCalledTimes(1); expect(call).toHaveBeenCalledWith('register_worker_v2', expect.objectContaining({ p_upi_id: null }));
  });
  it('rejects invalid UPI before any RPC', async () => { const call = reader(); expect(await registerWorkerV2({ ...base, upiId: 'bad' }, call, identity)).toEqual({ ok: false, error: 'invalid_upi_id' }); expect(call).not.toHaveBeenCalled(); });
  for (const c of [null, { ...config, collect_worker_upi: false }, { ...config, collect_worker_upi: 'true' }]) it(`OFF/unavailable permission refuses nonempty input without silent loss ${JSON.stringify(c)}`, async () => {
    const call = reader(c); expect(await registerWorkerV2({ ...base, upiId: 'asha@bank' }, call, identity)).toMatchObject({ ok: false }); expect(call.mock.calls.some(([n]) => n === 'register_worker_v2')).toBe(false);
  });
  it('rejects mismatched OTP phone before registration', async () => { const call = reader(); expect(await registerWorkerV2({ ...base, upiId: 'asha@bank' }, call, async () => ({ id: 'account-a', phone: '919999999999' }))).toEqual({ ok: false, error: 'verified_phone_mismatch' }); expect(call).not.toHaveBeenCalled(); });
  it('rejects account switching while permission loads', async () => {
    let account = 'account-a'; const call = vi.fn(async () => { account = 'account-b'; return { data: config, error: null }; });
    expect(await registerWorkerV2({ ...base, upiId: 'asha@bank' }, call, async () => ({ id: account, phone: '919876543210' }))).toEqual({ ok: false, error: 'not_signed_in' }); expect(call).toHaveBeenCalledTimes(1);
  });
  for (const error of ['invalid_upi_id','upi_collection_disabled','verified_phone_mismatch','phone_already_registered']) it(`preserves authoritative refusal ${error}`, async () => {
    const call = vi.fn(async (n: string) => n === 'get_worker_payout_onboarding_config' ? { data: config, error: null } : { data: null, error: { message: error } });
    expect(await registerWorkerV2({ ...base, upiId: 'asha@bank' }, call, identity)).toEqual({ ok: false, error });
  });
});

describe('permission and explicit same-session save confirmation', () => {
  it('times out unavailable permission instead of leaving signup blocked forever', async () => {
    vi.useFakeTimers();
    try { const response = readPayoutOnboardingConfig(() => new Promise(() => {})); await vi.advanceTimersByTimeAsync(6000); expect(await response).toBeNull(); } finally { vi.useRealTimers(); }
  });
  it('ordinary registration retains the Supabase client binding', async () => {
    h.save.mockResolvedValue({ data: success, error: null });
    expect(await registerWorkerV2(base)).toMatchObject({ ok: true });
    expect(h.save).toHaveBeenCalledWith('register_worker_v2', expect.objectContaining({ p_upi_id: null }));
  });
  it('reads current permission with no arguments', async () => { const call = reader(); expect(await readPayoutOnboardingConfig(call)).toEqual(config); expect(call).toHaveBeenCalledExactlyOnceWith('get_worker_payout_onboarding_config'); });
  for (const raw of [null, {}, { ...config, bank_required: true }, { ...config, execution_enabled: true }, { ...config, collect_worker_upi: 1 }, { ...config, message: 'new contract' }]) it(`does not authorize unknown permission ${JSON.stringify(raw)}`, () => expect(parsePayoutOnboardingConfig(raw)).toBeNull());
  for (const raw of [null, {}, success, { ok: true, upi_saved: false, execution_enabled: false }, { ok: true, upi_saved: true, execution_enabled: true }, { ok: true, upi_saved: true }]) it(`never claims a save from ${JSON.stringify(raw)}`, async () => { expect(explicitUpiConfirmation(raw)).toBe(false); expect(await saveOwnPayoutUpi('asha@bank', 'account-a', reader(config, raw), identity)).toEqual({ confirmed: false, reason: 'unavailable' }); });
  it('registration success followed by failed confirmation retries only the save', async () => {
    const call = reader(config, { ok: true }); expect(await registerWorkerV2({ ...base, upiId: 'asha@bank' }, call, identity)).toMatchObject({ ok: true });
    expect((await saveOwnPayoutUpi('asha@bank', 'account-a', call, identity)).confirmed).toBe(false);
    expect((await saveOwnPayoutUpi('asha@bank', 'account-a', call, identity)).confirmed).toBe(false);
    expect(call.mock.calls.filter(([n]) => n === 'register_worker_v2')).toHaveLength(1);
  });
  for (const reason of ['not_a_worker','worker_identity_not_unique','upi_collection_disabled','invalid_upi_id','upi_destination_in_use']) it(`does not bypass ${reason}`, async () => {
    const call = vi.fn(async (n: string) => n === 'get_worker_payout_onboarding_config' ? { data: config, error: null } : { data: null, error: { message: reason } });
    expect(await saveOwnPayoutUpi('asha@bank', 'account-a', call, identity)).toEqual({ confirmed: false, reason });
  });
  it('unknown save cannot clear a destination', async () => { const call = reader(); expect(await saveOwnPayoutUpi('', 'account-a', call, identity)).toEqual({ confirmed: false, reason: 'invalid_upi_id' }); expect(call).not.toHaveBeenCalled(); });
  it('ignores a late successful save after account switching', async () => { let account = 'account-a'; const call = vi.fn(async (n: string) => { if (n === 'save_my_payout_upi') account='account-b'; return { data: n === 'get_worker_payout_onboarding_config' ? config : saveSuccess, error:null }; }); expect(await saveOwnPayoutUpi('asha@bank','account-a',call,async () => ({id:account}))).toEqual({confirmed:false,reason:'identity_changed'}); });
  it('payment input is phone-bound and clears on logout', () => { holdSignupUpi('ASHA@BANK','9876543210'); expect(peekSignupUpi('+919876543210')).toBe('asha@bank'); expect(peekSignupUpi('9999999999')).toBe(''); holdSignupUpi('asha@bank','9876543210'); holdSignupBank(bank,'9876543210'); clearAccountBrowserData(); expect(peekSignupUpi('9876543210')).toBe(''); expect(peekSignupBank()).toBeNull(); });
});

describe('temporary hold is display-only and Cashfree remains authoritative', () => {
  const held = { bankEligible: false, maskedBankAccount: null, payoutMode: 'held' };
  it('shows independent hold guidance without activating Smart', () => expect(showTemporaryUpiNotice(config,held)).toBe(true));
  it('pausing new collection does not hide already-held earnings', () => expect(showTemporaryUpiNotice({...config,collect_worker_upi:false},held)).toBe(true));
  for (const status of [{...held,bankEligible:true},{...held,maskedBankAccount:'••••1234'},{...held,payoutMode:'instant'},{...held,payoutMode:'daily'},null]) it(`bank/unknown state is never overridden ${JSON.stringify(status)}`,()=>expect(showTemporaryUpiNotice(config,status)).toBe(false));
  it('missing permission never fabricates hold authority',()=>expect(showTemporaryUpiNotice(null,held)).toBe(false));
  for (const lang of ['en','hi','te'] as const) it(`exact ${lang} hold guidance, amounts and bank action`, async () => {
    await loadAllWorkerLanguages(); await i18n.changeLanguage(lang); const update=vi.fn(); render(<TemporaryUpiHoldNotice accountId="account-a" pending={179.25} held={179.25} onUpdateBank={update}/>);
    expect(screen.getByText(UPI_HOLD_TRANSLATIONS[lang])).toBeVisible(); expect(screen.getAllByText('₹179.25')).toHaveLength(2);
    const buttons=screen.getAllByRole('button'); fireEvent.click(buttons[1]); expect(update).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/8 PM|Saturday|paid successfully|failed/i)).toBeNull();
    expect(h.voice).toHaveBeenCalledWith('account-a',lang,true);
  });
  it('holds the exact owner English text',()=>expect(UPI_HOLD_TRANSLATIONS.en).toBe(UPI_HOLD_MESSAGE));
  it('ordinary app never calls the inactive Smart financial RPC or transfer endpoints',()=> {
    for(const file of ['src/lib/upiOnboarding.ts','src/pages/Auth.tsx','src/pages/OtpVerify.tsx','src/pages/AccountDetails.tsx','src/components/payouts/UpiDetailsEditor.tsx']) expect(readFileSync(file,'utf8')).not.toMatch(/get_my_smart_payout_contract|initiate-razorpay|release_held_earnings/);
    expect(readFileSync('src/pages/OtpVerify.tsx','utf8')).toContain('signupConsumedRef.current = true');
    expect(readFileSync('src/lib/upiOnboarding.ts','utf8')).not.toContain('.from(');
  });
});

describe('ordinary Payment Details retry',()=> {
  const show=()=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><UpiDetailsEditor accountId="account-a"/></MemoryRouter></QueryClientProvider>);
  it('success requires exact confirmation and clears input',async()=>{
    h.save.mockImplementation(async (n:string)=>({data:n==='get_worker_payout_onboarding_config'?config:saveSuccess,error:null})); show();
    fireEvent.change(screen.getByLabelText('UPI ID (optional)'),{target:{value:'asha@bank'}}); fireEvent.click(screen.getByRole('button',{name:'Save UPI ID'}));
    expect(await screen.findByText('UPI ID saved. This is not provider verification. UPI payouts are temporarily unavailable.')).toBeVisible(); expect(screen.getByLabelText('UPI ID (optional)')).toHaveValue('');
  });
  it('failed confirmation leaves a retry and never claims saved',async()=>{
    h.save.mockImplementation(async (n:string)=>({data:n==='get_worker_payout_onboarding_config'?config:{ok:true},error:null})); show();
    fireEvent.change(screen.getByLabelText('UPI ID (optional)'),{target:{value:'asha@bank'}}); fireEvent.click(screen.getByRole('button',{name:'Save UPI ID'}));
    expect(await screen.findByText('UPI ID was not confirmed. Please try saving it again.')).toBeVisible(); expect(screen.getByLabelText('UPI ID (optional)')).toHaveValue('asha@bank');
    expect(h.save.mock.calls.some(([n])=>n==='register_worker_v2')).toBe(false);
  });
  it('denied permission keeps registration optional without authorizing a write',()=>{h.config={...config,collect_worker_upi:false};show();expect(screen.getByLabelText('UPI ID (optional)')).toBeDisabled();expect(screen.getByRole('button',{name:'Save UPI ID'})).toBeDisabled();expect(h.save).not.toHaveBeenCalled();});
});
