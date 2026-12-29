import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/** One non-overlapping read loop. Not for mutations, OTP or action authorization. */
export function startReadLoop(options: {
  read: (signal: AbortSignal) => Promise<boolean | void>;
  intervalMs: number;
  immediate?: boolean;
  backgroundIntervalMs?: number;
  maxFailures?: number;
  events?: string[];
  foregroundChanged?: (visible: boolean) => void;
}) {
  const controller = new AbortController();
  let disposed = false, running = false, failures = 0, lastWake = -Infinity;
  let nativeActive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let native: { remove: () => Promise<void> } | undefined;
  const visible = () => nativeActive && document.visibilityState !== 'hidden';
  const period = () => visible() ? options.intervalMs : options.backgroundIntervalMs;
  const allowed = () => !disposed && navigator.onLine !== false && period() !== undefined;
  const schedule = () => {
    clearTimeout(timer);
    if (!allowed() || failures >= (options.maxFailures ?? Infinity)) return;
    const base = period()!;
    const delay = failures ? Math.min(Math.max(base, 60_000), base * 2 ** Math.min(failures, 6) * (1 + Math.random() * .2)) : base;
    timer = setTimeout(() => void run(), delay);
  };
  const run = async () => {
    if (!allowed() || running) return;
    running = true; clearTimeout(timer);
    try { const ok = await options.read(controller.signal); failures = ok === false ? failures + 1 : 0; }
    catch { failures++; }
    finally { running = false; schedule(); }
  };
  const wake = () => {
    options.foregroundChanged?.(visible());
    clearTimeout(timer);
    if (allowed() && !visible()) { schedule(); return; }
    if (allowed()) {
      // Web + native resume/reconnect often arrive together. Never duplicate a read.
      if (Date.now() - lastWake >= 1000) { lastWake = Date.now(); failures = 0; void run(); }
      else schedule();
    }
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('offline', wake);
  options.events?.forEach(name => window.addEventListener(name, wake));
  if (Capacitor.isNativePlatform()) void App.addListener('appStateChange', ({ isActive }) => {
    nativeActive = isActive; wake();
  }).then(h => { if (disposed) void h.remove(); else native = h; }).catch(() => {});
  if (options.immediate === false) schedule(); else void run();
  return () => {
    disposed = true; controller.abort(); clearTimeout(timer); void native?.remove();
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake); window.removeEventListener('offline', wake);
    options.events?.forEach(name => window.removeEventListener(name, wake));
  };
}
