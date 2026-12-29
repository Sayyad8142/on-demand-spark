/** A display/read lifetime, never an authentication or authorization substitute. */
let generation = 0;
let lifetime = new AbortController();
const advance = () => { lifetime.abort(); lifetime = new AbortController(); generation += 1; };
let account: string | null | undefined;
export const STARTUP_AUTH_RECOVERED = "startupAuthRecovered";
export const STARTUP_RECOVERY = "startupRecovery";

export function setStartupAccount(userId: string | null | undefined): void {
  if (account !== userId) { advance(); account = userId; }
}

/** Invalidate immediately when logout begins, before network cleanup. */
export function invalidateStartupAccount(): void { advance(); account = null; }

/** Cancellation before identity is restored; never grants authentication or booking access. */
export function captureStartupLifetime() {
  const held = generation;
  return { signal: lifetime.signal, current: () => held === generation };
}

export function captureStartupScope(userId?: string | null) {
  const held = generation;
  return { signal: lifetime.signal, current: () => held === generation && (account === undefined || (!!userId && account === userId)) };
}

export function assertStartupScope(scope: ReturnType<typeof captureStartupScope>): void {
  if (!scope.current()) throw new Error("Obsolete account request");
}