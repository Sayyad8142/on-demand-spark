import { captureStartupScope } from './startupSession';

type Handle = { remove(): Promise<void> };
const owners = new Set<() => void>();
export const stopAllPushListeners = () => owners.forEach(stop => stop());
/** Own only these listeners; never remove another push consumer's subscriptions. */
export function createPushListenerLifetime() {
  let epoch = 0;
  let owner: string | undefined;
  let flight: Promise<void> | undefined;
  let isCurrent = () => false;
  let handles: Handle[] = [];
  const remove = (handle?: Handle) => {
    try { if (handle) void Promise.resolve(handle.remove()).catch(() => {}); }
    catch { /* Native cleanup must never prevent account invalidation. */ }
  };
  const stop = () => {
    epoch += 1;
    owner = undefined;
    flight = undefined;
    handles.forEach(remove);
    handles = [];
  };
  owners.add(stop);
  const start = (userId: string | undefined, setup: (current: () => boolean, add: (handle: Promise<Handle>) => Promise<void>) => Promise<void>) => {
    if (flight && owner === userId && isCurrent()) return flight;
    stop();
    owner = userId;
    const held = epoch;
    const scope = captureStartupScope(userId);
    const current = () => held === epoch && scope.current();
    isCurrent = current;
    const pending = Promise.resolve().then(() => setup(current, async promise => {
      const handle = await promise;
      if (current()) { if (handle) handles.push(handle); }
      else remove(handle);
    })).catch(error => {
      if (held === epoch) stop();
      throw error;
    });
    flight = pending;
    return pending;
  };
  return { start, stop };
}