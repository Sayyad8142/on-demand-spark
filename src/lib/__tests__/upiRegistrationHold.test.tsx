import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { SmartSignupPreview } from '@/components/payouts/smart/SmartSignupPreview';
import { PayoutBalances, PayoutPlanCard, SmartNextSettlement } from '@/components/payouts/smart/SmartPayoutViews';
import { buildAdminFixture } from '../smartPayoutFixtures';
import { adaptAdminSmartContract, smartPayoutDisplay } from '../smartPayoutAdmin';
import { earliestSettlement, processingRemaining, temporaryUpiUnavailable } from '../smartPayout';
import { payoutGuidance } from '@/hooks/useSmartPayoutVoice';
import { smartText, type SmartLanguage } from '@/i18n/smartPayoutMessages';

vi.mock('@/components/bank/PassbookScanCard', () => ({ PassbookScanCard: () => <p>Local passbook scanner</p> }));
vi.mock('@/components/bank/BankFields', () => ({ BankFields: () => <p>Manual bank fields</p>, BankSecurityNote: () => null }));
vi.mock('@/hooks/useSmartPayoutVoice', async importOriginal => ({ ...await importOriginal<typeof import('@/hooks/useSmartPayoutVoice')>(), useSmartPayoutVoice: () => ({ state: 'idle', message: null, toggle: vi.fn() }) }));
afterEach(cleanup);
const raw = () => buildAdminFixture('collection-authorized-execution-off');
const sample = () => smartPayoutDisplay(raw());
const message = 'Your earnings are safe. UPI payouts are temporarily unavailable. Update your bank account details to receive eligible bank payouts.';

describe('Admin-authorized temporary UPI presentation', () => {
 it('uses unchanged authoritative collection-only input', () => {
  const c = raw();
  expect(adaptAdminSmartContract(c, c.account_key).kind).toBe('ready');
  expect(temporaryUpiUnavailable(sample())).toBe(true);
  expect(smartText('temporaryUpiHold', 'en')).toBe(message);
 });
 it('inactive feature cannot label a temporary hold', () => expect(temporaryUpiUnavailable({ ...sample(), feature_authorized: false })).toBe(false));
 it('collection OFF does not hide the explicit hold of an already accepted UPI worker', () => expect(temporaryUpiUnavailable({ ...sample(), upi_collection_authorized: false })).toBe(true));
 it('execution authorization ends temporary guidance without resetting progress', () => {
  const s = sample();
  expect(temporaryUpiUnavailable({ ...s, upi_execution_authorized: true })).toBe(false);
  expect(s.eligible_completed_bookings).toBe(3);
  expect(s.plan).toBe('upi_daily');
 });
 it.each(['paid', 'processing', 'failed', 'unknown', 'reconciliation_pending', 'manually_settled', 'returned'] as const)('never replaces genuine %s', payment_status => expect(temporaryUpiUnavailable({ ...sample(), payment_status })).toBe(false));
 it('requires the explicit reason, not just a disabled switch', () => expect(temporaryUpiUnavailable({ ...sample(), reason_code: 'provider_approval_pending' })).toBe(false));
 it('does not apply to eligible bank workers', () => {
  const s = smartPayoutDisplay(buildAdminFixture('active:cashfree_daily'));
  expect(temporaryUpiUnavailable(s)).toBe(false);
  expect(earliestSettlement(s)).toBe(s.next_processing_at);
  expect(payoutGuidance(s, 'en')).not.toContain(message);
 });
 it('unavailable UPI never shows an initiation or retry countdown', () => {
  const s = sample();
  expect(earliestSettlement(s)).toBeNull();
  expect(processingRemaining(s, 0)).toEqual({ kind: 'status' });
  const { container } = render(<SmartNextSettlement data={s} lang="en" elapsedMs={0} remaining={{ kind: 'countdown', ms: 60000 }} />);
  expect(container).toBeEmptyDOMElement();
 });
 it.each(['en', 'hi', 'te'] as const)('speaker uses only the same hold guidance in %s', lang => expect(payoutGuidance(sample(), lang)).toBe(smartText('temporaryUpiHold', lang)));
 it('shows exact guidance and actionable bank update, not payment success or failure', () => {
  const onUpdate = vi.fn();
  render(<PayoutPlanCard data={sample()} lang="en" account="synthetic" onUpdateBankDetails={onUpdate} />);
  expect(screen.getByRole('status')).toHaveTextContent(message);
  fireEvent.click(screen.getByRole('button', { name: 'Update Bank Details' }));
  expect(onUpdate).toHaveBeenCalledOnce();
  expect(screen.getByText('Payout temporarily pending')).toBeVisible();
  expect(screen.queryByText('Payment completed')).not.toBeInTheDocument();
  expect(screen.queryByText('Payment failed')).not.toBeInTheDocument();
 });
 it('displays synthetic server balances unchanged, with no sum or payout invention', () => {
  // Local test data only, not a new Admin fixture or any live account.
  const c = raw(); c.summary.pending_paise = 17900; c.summary.held_paise = 35800; c.summary.recorded_total_paise = 53700;
  const result = adaptAdminSmartContract(c, c.account_key);
  expect(result.kind).toBe('ready');
  const s = smartPayoutDisplay(c);
  expect(s.pending_paise).toBe(17900); expect(s.held_paise).toBe(35800); expect(s.recorded_total_paise).toBe(53700);
  render(<PayoutBalances data={s} lang="en" />);
  expect(screen.getByText('₹179.00')).toBeVisible(); expect(screen.getByText('₹358.00')).toBeVisible();
 });
});

describe('UPI-only registration preparation', () => {
 const show = (lang: SmartLanguage, authorized: boolean) => render(<SmartSignupPreview lang={lang} upiAuthorized={authorized} upiExecutionAuthorized={false} onSkip={vi.fn()} />);
 it.each(['en', 'hi', 'te'] as const)('valid UPI-only local review needs no bank in %s', lang => {
  show(lang, true);
  fireEvent.click(screen.getByRole('button', { name: smartText('upi', lang) }));
  const input = screen.getByLabelText(smartText('upi', lang));
  fireEvent.change(input, { target: { value: 'synthetic@upi' } });
  expect(screen.getByRole('button', { name: smartText('save', lang) })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: smartText('save', lang) }));
  expect(input).toHaveValue('');
  expect(screen.queryByText('Manual bank fields')).not.toBeInTheDocument();
  expect(screen.getByText(smartText('temporaryUpiHold', lang))).toBeVisible();
  expect(screen.getByText(smartText('upiSyntaxOnly', lang))).toBeVisible();
 });
 it('denied collection cannot enter or submit UPI, while Skip remains enabled', () => {
  show('en', false); fireEvent.click(screen.getByRole('button', { name: 'UPI ID' }));
  expect(screen.getByLabelText('UPI ID')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Preview submission' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Skip for now' })).toBeEnabled();
 });
 it('invalid UPI cannot pass local review', () => {
  show('en', true); fireEvent.click(screen.getByRole('button', { name: 'UPI ID' }));
  fireEvent.change(screen.getByLabelText('UPI ID'), { target: { value: 'invalid' } });
  expect(screen.getByRole('button', { name: 'Preview submission' })).toBeDisabled();
 });
 it('bank scanner and manual entry remain available without UPI', () => {
  show('en', false); expect(screen.getByText('Local passbook scanner')).toBeVisible(); expect(screen.getByText('Manual bank fields')).toBeVisible();
 });
 it('production onboarding never sends a UPI payout destination; the isolated preview stays separate', () => {
  expect(readFileSync('src/lib/bankOnboarding.ts', 'utf8')).toContain('p_upi_id: null');
  expect(readFileSync('src/main.tsx', 'utf8')).toContain("if (import.meta.env.MODE === 'smart-payout-candidate')");
  expect(readFileSync('src/pages/SmartPayoutCandidate.tsx', 'utf8')).not.toContain('supabase');
 });
});