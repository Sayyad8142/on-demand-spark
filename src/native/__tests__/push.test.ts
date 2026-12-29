import { beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ listeners: new Map<string, (v: { value: string }) => void>(), register: vi.fn(), sync: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: {
  checkPermissions: async () => ({ receive: 'granted' }),
  addListener: async (name: string, cb: (v: { value: string }) => void) => { h.listeners.set(name, cb); return { remove: vi.fn() }; },
  register: h.register,
} }));
vi.mock('@/lib/pushToken', () => ({ syncTokenToBackend: h.sync }));
beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); h.listeners.clear(); h.sync.mockResolvedValue(true); });
describe('native registration lifecycle', () => {
  it('reinitializes after logout with the same account and ignores the removed callback', async () => {
    const { initNativePush, stopNativePush } = await import('../push');
    await initNativePush('first');
    const stale = h.listeners.get('registration');
    stopNativePush();
    await stale?.({ value: 'old-token' });
    expect(h.sync).not.toHaveBeenCalled();
    await initNativePush('first');
    await h.listeners.get('registration')?.({ value: 'new-token' });
    expect(h.sync).toHaveBeenCalledWith('new-token', 'first', 'native-registration-event');
  });
  it('coalesces concurrent initialization and repeated resumes without repeated registration', async () => {
    const { initNativePush } = await import('../push');
    await Promise.all([initNativePush('first'), initNativePush('first')]);
    await initNativePush('first');
    expect(h.register).toHaveBeenCalledTimes(1);
  });
  it('never attributes a delayed previous-account registration callback to the next account', async () => {
    const { initNativePush } = await import('../push');
    await initNativePush('first');
    const stale = h.listeners.get('registration');
    await initNativePush('second');
    await stale?.({ value: 'old-token' });
    expect(h.sync).not.toHaveBeenCalled();
    await h.listeners.get('registration')?.({ value: 'current-token' });
    expect(h.sync).toHaveBeenCalledWith('current-token', 'second', 'native-registration-event');
  });
  it('handles an immediate registration token for the current account', async () => {
    h.register.mockImplementation(async () => h.listeners.get('registration')?.({ value: 'same-device-token' }));
    const { initNativePush } = await import('../push');
    await initNativePush('first');
    expect(h.sync).toHaveBeenCalledWith('same-device-token', 'first', 'native-registration-event');
    await initNativePush('second');
    expect(h.sync).toHaveBeenCalledWith('same-device-token', 'second', 'native-registration-event');
  });
  it('syncs a rotated token received after initialization', async () => {
    h.register.mockResolvedValue(undefined);
    const { initNativePush } = await import('../push');
    await initNativePush('current');
    await h.listeners.get('registration')?.({ value: 'rotated-device-token' });
    expect(h.sync).toHaveBeenCalledWith('rotated-device-token', 'current', 'native-registration-event');
  });
});