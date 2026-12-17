/** Additive Admin contract. Enable only after hosted compatibility and authorized device checks. */
export const DEVICE_REGISTRATION_V2_ENABLED = false;
export const CONNECTIVITY_RETRY_DELAYS = [2_000, 5_000] as const;
export const CONNECTIVITY_TIMEOUT_MS = 6_000;
export const FCM_TOKEN_SYNCHRONIZED = 'fcmTokenSynchronized';

/** One installation ID, not an account ID or authorization credential. Native owns its copy. */
export async function nativeInstallationId(): Promise<string | null> {
  const bridge = window.Capacitor?.Plugins?.AuthBridge;
  if (!bridge?.getInstallationId) return null;
  const result = await bridge.getInstallationId();
  return typeof result?.id === 'string' ? result.id : null;
}
