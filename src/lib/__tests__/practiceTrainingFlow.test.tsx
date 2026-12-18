import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const safety = vi.hoisted(() => ({ safe: true, checking: false, worker: null, refresh: vi.fn(async () => true) }));
const send = vi.hoisted(() => vi.fn());
const native = vi.hoisted(() => ({ platform: 'web', checkNotificationState: vi.fn(), openNotificationSettings: vi.fn(), cancel: vi.fn(async () => undefined), getState: vi.fn(), resume: null as null | ((event: { isActive: boolean }) => void), remove: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => native.platform, isNativePlatform: () => native.platform === 'android' }, registerPlugin: () => native }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(async (_event, callback) => { native.resume = callback; return { remove: native.remove }; }) } }));

vi.mock('@/lib/practiceNotification', async (original) => ({ ...await original<typeof import('@/lib/practiceNotification')>(), sendPracticePush: send }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'worker-test' } }) }));
vi.mock('@/hooks/usePracticeSafety', () => ({ usePracticeSafety: () => safety }));
vi.mock('@/i18n/practice', () => ({ practiceText: (key: string) => key }));
import TestBooking from '@/pages/TestBooking';
describe('practice screen flow', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    safety.safe = true; safety.checking = false; safety.refresh.mockResolvedValue(true);
    send.mockReset(); native.platform = 'web'; native.resume = null; native.checkNotificationState.mockReset(); native.openNotificationSettings.mockReset();
  });
  it('accept, wrong/correct start OTP, wrong/correct completion OTP, repeat', async () => {
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'local' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'accept' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'accept' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'start' })).toBeInTheDocument());
    expect(screen.getByText('1234').parentElement).toHaveTextContent('startOtpCode');
    expect(screen.queryByText('checks')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'start' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'otp' })).toBeInTheDocument());
    fireEvent.change(screen.getByRole('textbox', { name: 'otp' }), { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: 'verify' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('wrongOtp'));
    fireEvent.change(screen.getByRole('textbox', { name: 'otp' }), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'verify' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'complete' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'complete' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'otp' })).toBeInTheDocument());
    fireEvent.change(screen.getByRole('textbox', { name: 'otp' }), { target: { value: '1111' } });
    fireEvent.click(screen.getByRole('button', { name: 'verify' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('wrongOtp'));
    fireEvent.change(screen.getByRole('textbox', { name: 'otp' }), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'verify' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'success' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'done' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'local' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'local' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'accept' })).toBeInTheDocument());
  });
  it('Try Again performs a fresh send and duplicate taps do not send twice', async () => {
    send.mockResolvedValue({ sent: false, reason: 'approval' });
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'send' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const firstId = send.mock.calls[0][0].id;
    await waitFor(() => expect(screen.getByRole('button', { name: 'again' })).toBeEnabled());
    const button = screen.getByRole('button', { name: 'again' });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send.mock.calls[1][0].id).not.toBe(firstId);
  });
  it('uncertain sends wait for receipt instead of offering immediate retries', async () => {
    send.mockResolvedValue({ sent: false, reason: 'delivery_unknown' });
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'send' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'again' })).not.toBeInTheDocument());
  });
  it('opens notification settings for explicit denial and clears it on resume without resending', async () => {
    native.platform = 'android'; send.mockResolvedValue({ sent: false, reason: 'permission' });
    native.openNotificationSettings.mockResolvedValue({ opened: true });
    native.checkNotificationState.mockResolvedValue({ enabled: true });
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'send' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'openSettings' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'openSettings' }));
    await waitFor(() => expect(native.openNotificationSettings).toHaveBeenCalledOnce());
    await waitFor(() => expect(native.resume).not.toBeNull());
    native.resume!({ isActive: true });
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'openSettings' })).not.toBeInTheDocument();
  });
  it.each(['setup', 'service_unavailable', 'token_missing', 'offline'])('shows %s without sending the worker to permission settings', async reason => {
    send.mockResolvedValue({ sent: false, reason });
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'send' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(reason));
    expect(screen.queryByRole('button', { name: 'openSettings' })).not.toBeInTheDocument();
  });
  it('accepted request is not confirmed device receipt', async () => {
    send.mockResolvedValue({ sent: true });
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'send' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'requested' })).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'received' })).not.toBeInTheDocument();
  });
  it('shows only the fictional booking and never a technical checklist', async () => {
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    expect(screen.queryByText('checks')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'local' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'accept' })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'accept' }));
    await waitFor(() => expect(screen.getByText('Demo Community')).toBeInTheDocument());
    for (const value of ['Tower 5', '1204', '2BHK', 'Demo Customer', '₹100']) expect(screen.getByText(value)).toBeInTheDocument();
    expect(screen.queryByText('Dishwashing')).not.toBeInTheDocument();
  });
  it('refuses practice when current work cannot be checked', async () => {
    safety.refresh.mockResolvedValue(false);
    render(<MemoryRouter><TestBooking /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'local' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'blocked' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'accept' })).not.toBeInTheDocument();
  });
});