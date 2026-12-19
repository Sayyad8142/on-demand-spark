import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@/i18n/config';
import ScoreHistory from '@/pages/ScoreHistory';
import RecentScoreChanges from '@/components/profile/RecentScoreChanges';
import type { ScoreChange } from '@/lib/performanceScoreHistory';
type HistoryQueryFixture = {
  data?: { pages: { available: boolean; items: ScoreChange[]; current_score: string; reconciled: boolean; tracking_start?: string; history_complete?: boolean; history_revision?: string }[] };
  hasNextPage: boolean; isFetching: boolean; isError: boolean; isLoading: boolean;
  fetchStatus?: 'idle' | 'paused'; refetch: () => void;
};
const state = vi.hoisted(() => ({ query: {} as HistoryQueryFixture, worker: { id: 'worker-a' } as {id:string} | null, profileRefetch: vi.fn(), native: false, callback: null as null | (() => void), remove: vi.fn(), refetch: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-a' } }) }));
vi.mock('@/hooks/useWorkerProfile', () => ({ useWorkerProfile: () => ({ worker: state.worker, loading: false, refetch: state.profileRefetch }) }));
vi.mock('@/hooks/useWorkerPriority', () => ({ useWorkerPriority: () => ({ data: { score: 72 }, isError: false }) }));
vi.mock('@/hooks/usePriorityScoreV2', () => ({ usePriorityScoreV2: () => ({ data: null }) }));
vi.mock('@/hooks/useScoreHistoryScreen', () => ({ useScoreHistoryScreen: () => state.query }));
vi.mock('@/hooks/usePerformanceScoreHistory', () => ({ usePerformanceScoreHistory: () => state.query }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => state.native ? 'android' : 'web' } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn((_event, callback) => { state.callback = callback; return Promise.resolve({ remove: state.remove }); }) } }));
const row = (sequence: string, time: string, difference: string, reason: string): ScoreChange => ({ event_id: sequence, sequence, reason_code: reason, reason_codes: [reason], previous_score: '50', updated_score: '55', difference, server_at: time, component_changes: {}, booking_id: null, policy_version: 'test' });
const now = new Date(); const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(now); const prefix = `${month.find(p => p.type === 'year')!.value}-${month.find(p => p.type === 'month')!.value}`;
const items = [row('3', `${prefix}-18T10:00:00Z`, '-5', 'completed_expired'), row('2', `${prefix}-18T09:00:00Z`, '-10', 'penalty_added'), row('1', `${prefix}-18T08:00:00Z`, '5', 'booking_completed')];
function mount(start = '/score-history') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[start]}><Routes><Route path="/profile" element={<><h1>Profile destination</h1><RecentScoreChanges workerId="worker-a" score={72} /></>} /><Route path="/score-history" element={<ScoreHistory />} /></Routes></MemoryRouter></QueryClientProvider>);
}
beforeEach(async () => {
  await i18n.changeLanguage('en'); state.worker = { id: 'worker-a' }; state.profileRefetch.mockReset(); state.native = false; state.callback = null; state.remove.mockReset(); state.refetch.mockReset();
  state.query = { data: { pages: [{ available: true, items, current_score: '72', reconciled: true, tracking_start: '2020-01-01T00:00:00Z', history_complete: true, history_revision: '3' }] }, hasNextPage: false, isFetching: false, isError: false, isLoading: false, refetch: state.refetch };
});
describe('dedicated score history screen', () => {
  it.each(['en', 'hi', 'te'])('navigates from Profile and back without dialogs or native selects in %s', async lang => {
    await i18n.changeLanguage(lang); const view = mount('/profile');
    fireEvent.click(screen.getByRole('link', { name: i18n.t('scoreHistory.full') }));
    expect(screen.getByRole('heading', { name: i18n.t('scoreHistory.title') })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: i18n.t('scoreHistory.thisMonth') })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(3); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(view.container.querySelector('select')).toBeNull();
    expect(screen.getByText(i18n.t('scoreHistory.automatic'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: i18n.t('scoreHistory.back') })); expect(screen.getByText('Profile destination')).toBeInTheDocument();
  });
  it('switches calendar months and back, keeps day events and exact totals', () => {
    mount(); expect(screen.getByText('+5', { selector: 'dd' })).toBeInTheDocument(); expect(screen.getByText('−15')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('tab', { name: 'Last Month' })); expect(screen.getByText('No recorded score changes this month.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'This Month' })); expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
  it('uses orange for natural expiry, green gains and red penalties', () => {
    mount(); const rows = screen.getAllByRole('listitem');
    expect(rows[0].querySelector('.text-amber-700')).toHaveTextContent('−5');
    expect(rows[1].querySelector('.text-destructive')).toHaveTextContent('−10');
    expect(rows[2].querySelector('.text-emerald-700')).toHaveTextContent('+5');
  });
  it('does not display incomplete sums as monthly totals', () => {
    state.query.hasNextPage = true; state.query.isFetching = true; mount();
    expect(screen.getByRole('status')).toBeInTheDocument(); expect(screen.queryByText('−15')).not.toBeInTheDocument();
  });
  it('labels mid-month recorded sums as partial and never reports unrecorded last month as zero', () => {
    state.query.data.pages[0].tracking_start = `${prefix}-18T00:00:00Z`; mount();
    expect(screen.getByText(i18n.t('scoreHistory.partial'))).toBeInTheDocument();
    expect(screen.getByText('+5', { selector: 'dd' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Last Month' }));
    expect(screen.getByText(i18n.t('scoreHistory.missingPeriod'))).toBeInTheDocument();
    expect(screen.queryByText('+0', { selector: 'dd' })).not.toBeInTheDocument();
    expect(screen.queryByText(i18n.t('scoreHistory.empty'))).not.toBeInTheDocument();
  });
  it('rejects inconsistent page revisions and retries the backend', () => {
    state.query.data.pages.push({ ...state.query.data.pages[0], items: [], history_revision: '4' }); mount();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('+5', { selector: 'dd' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })); expect(state.refetch).toHaveBeenCalledOnce();
  });
  it('missing ledger shows accurate unavailable state and retry, not an update promise', () => {
    state.query.data.pages[0].available = false; state.query.data.pages[0].items = []; mount();
    expect(screen.getByText(i18n.t('scoreHistory.unavailable'))).toBeInTheDocument(); expect(screen.queryByText('−15')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })); expect(state.refetch).toHaveBeenCalledOnce();
  });
  it('failed profile resolution shows an error and retries the profile, not disabled history', () => {
    state.worker = null; state.query.data = undefined; mount();
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('scoreHistory.error'));
    expect(screen.queryByText(i18n.t('scoreHistory.unavailable'))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(state.profileRefetch).toHaveBeenCalledOnce(); expect(state.refetch).not.toHaveBeenCalled();
  });
  it.each(['error', 'offline'])('shows %s and retry without fake totals', kind => {
    state.query.isError = kind === 'error'; state.query.fetchStatus = kind === 'offline' ? 'paused' : 'idle'; mount();
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t(`scoreHistory.${kind}`)); expect(screen.queryByText('−15')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })); expect(state.refetch).toHaveBeenCalledOnce();
  });
  it('Android Back returns to Profile and cleans up its listener', async () => {
    state.native = true; const view = mount(); await waitFor(() => expect(state.callback).not.toBeNull());
    act(() => state.callback!()); expect(screen.getByText('Profile destination')).toBeInTheDocument(); view.unmount(); expect(state.remove).toHaveBeenCalledOnce();
  });
  it('Android Back cannot navigate behind a visible update prompt', async () => {
    state.native = true; mount(); await waitFor(() => expect(state.callback).not.toBeNull());
    const prompt = document.createElement('div'); prompt.className = 'worker-update-screen'; document.body.append(prompt);
    act(() => state.callback!()); expect(screen.getByRole('heading', { name: 'Score History' })).toBeInTheDocument(); prompt.remove();
  });
});