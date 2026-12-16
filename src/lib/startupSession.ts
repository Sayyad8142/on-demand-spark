/** A display/read lifetime, never an authentication or authorization substitute. */
let generation = 0;
let account: string | null | undefined;
export const STARTUP_AUTH_RECOVERED = "startupAuthRecovered";
export const STARTUP_RECOVERY = "startupRecovery";

export function setStartupAccount(userId: string | null | undefined): void {
  if (account !== userId) { generation += 1; account = userId; }
}

/** Invalidate immediately when logout begins, before network cleanup. */
export function invalidateStartupAccount(): void { generation += 1; account = null; }

export function captureStartupScope(userId?: string | null) {
  const held = generation;
  return { current: () => held === generation && (account === undefined || (!!userId && account === userId)) };
}

export function assertStartupScope(scope: ReturnType<typeof captureStartupScope>): void {
  if (!scope.current()) throw new Error("Obsolete account request");
}