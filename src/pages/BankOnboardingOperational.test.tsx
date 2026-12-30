import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
const h = vi.hoisted(() => ({ status: 'current', current: 'draft', calls: vi.fn() }));
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const WORKER = '22222222-2222-4222-8222-222222222222';
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }) }));
vi.mock('@/components/bank/SignupBankOnboarding', () => ({ SignupBankOnboarding: ({ onCompleted }: { onCompleted: () => void }) => <button onClick={onCompleted}>Complete registration</button> }));
vi.mock('@/lib/bankVerification', () => ({ makeAuthenticatedBankTransport: () => ({ invoke: vi.fn() }), isVerificationId: (id: unknown) => typeof id === 'string' && id.length === 36 }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: { user: { id: '11111111-1111-4111-8111-111111111111' }, access_token: 'isolated-token' } }, error: null }) },
  rpc: function (name: string) { h.calls(name); return { abortSignal: async () => ({ data: { contract_version: 1, status: h.status, worker_id: h.status === 'current' ? '22222222-2222-4222-8222-222222222222' : null, bank_requirement: 'required' }, error: null }) }; },
  functions: { invoke: async () => ({ data: { onboarding_state: h.current, worker_id: '22222222-2222-4222-8222-222222222222', restricts_work: h.current === 'draft' }, error: null }) },
} }));
vi.mock('@/components/bank/RegistrationResume', () => ({ RegistrationResume: () => <p>Registration resume</p> }));
import BankOnboarding from './BankOnboarding';
import { saveApplicant, readApplicant } from '@/lib/workerBankOnboarding';
import { setStartupAccount } from '@/lib/startupSession';
beforeEach(() => { h.status = 'current'; h.current = 'draft'; h.calls.mockClear(); sessionStorage.clear(); setStartupAccount(ACCOUNT); });
afterEach(() => { cleanup(); setStartupAccount(undefined); });
const open = (applicant = true) => {
  if (applicant) saveApplicant(ACCOUNT, { fullName: 'Synthetic Worker', services: ['maid'], community: 'synthetic' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['worker-operational-state', ACCOUNT], { contract_version: 1, status: 'fresh_registration_required', worker_id: null, bank_requirement: 'required' });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/bank-onboarding']}><Routes><Route path="/bank-onboarding" element={<BankOnboarding />} /><Route path="/account-details" element={<p>Current bank account screen</p>} /><Route path="/home" element={<p>Current Home screen</p>} /></Routes></MemoryRouter></QueryClientProvider>);
  return client;
};
it('completion refreshes the shared operational identity before navigating, preventing the auth/home loop', async () => {
  const client = open(); fireEvent.click(await screen.findByRole('button', { name: 'Complete registration' }));
  await screen.findByText('Current bank account screen');
  expect(client.getQueryData(['worker-operational-state', ACCOUNT])).toMatchObject({ status: 'current', worker_id: WORKER });
  expect(readApplicant(ACCOUNT)).toBeNull(); expect(h.calls).toHaveBeenCalledWith('get_my_worker_operational_state'); client.clear();
});
it('a completed server draft also refreshes the shared state before the Home redirect', async () => {
  h.current = 'completed'; const client = open(false); await screen.findByText('Current Home screen');
  expect(client.getQueryData(['worker-operational-state', ACCOUNT])).toMatchObject({ status: 'current', worker_id: WORKER }); client.clear();
});
it.each(['unavailable', 'reauthentication_required'])('a %s completion check keeps personal resume information and never enters operational screens', async status => {
  const client = open(); const button=await screen.findByRole('button', { name: 'Complete registration' }); h.status=status; fireEvent.click(button);
  await screen.findByRole('alert'); expect(screen.queryByText('Current bank account screen')).toBeNull();
  expect(readApplicant(ACCOUNT)?.fullName).toBe('Synthetic Worker');
  expect(client.getQueryData(['worker-operational-state', ACCOUNT])).toMatchObject({ status: 'fresh_registration_required' }); client.clear();
});

it('fresh eligibility opens mandatory bank fields without calling the absent draft endpoint',async()=>{h.status='fresh_registration_required';const client=open();await screen.findByTestId('fresh-bank-registration');expect(screen.queryByRole('button',{name:'Complete registration'})).toBeNull();client.clear();});
