import { assertOnline, boundedRead } from './requestTimeout';
import { assertStartupScope, captureStartupScope } from './startupSession';
import { focusManager } from '@tanstack/react-query';

// Execute the local offline check rather than pausing indefinitely before queryFn.
// Reconnect refetches display data only while the app is foregrounded.
export const DISPLAY_READ_OPTIONS = { retry: false, networkMode: 'always', refetchOnReconnect: () => focusManager.isFocused() } as const;

/** Read-only display boundary. Null/malformed/outage answers must not erase verified data. */
export async function displayRead<T>(read: () => PromiseLike<T | null | undefined>, accountId?: string | null): Promise<T> {
  assertOnline();
  const scope = captureStartupScope(accountId);
  assertStartupScope(scope);
  const value = await boundedRead(() => read(), scope.signal);
  assertStartupScope(scope);
  if (value == null) throw new Error('Display information unavailable');
  return value;
}