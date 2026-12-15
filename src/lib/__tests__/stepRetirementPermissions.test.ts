import { beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ register: vi.fn(), notifications: vi.fn(async () => ({ receive: 'granted' })), overlay: vi.fn(async () => ({ granted: true })), battery: vi.fn(async () => ({ ignoring: true })) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' }, registerPlugin: h.register }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: { checkPermissions: h.notifications } }));
vi.mock('@capacitor/app', () => ({ App: {} }));
import { checkAllPermissions } from '../permissions';
beforeEach(() => { vi.clearAllMocks(); h.register.mockImplementation((name: string) => {
  if (name === 'OverlayPlugin') return { checkPermission: h.overlay };
  if (name === 'BatteryOptimization') return { isIgnoring: h.battery };
  throw new Error(`Unexpected native plugin: ${name}`);
}); });
it('onboarding reads only booking and connectivity permissions without registering step sensors', async () => {
  expect((await checkAllPermissions()).map(p => p.id)).toEqual(['notifications','overlay','battery']);
  expect(h.register.mock.calls.every(([name]) => name !== 'StepCounter')).toBe(true);
  expect(h.notifications).toHaveBeenCalled(); expect(h.overlay).toHaveBeenCalled(); expect(h.battery).toHaveBeenCalled();
});
