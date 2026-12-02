/** In-memory interruption guard; never stores payment/OTP values or changes work access. */
const operations = new Set<symbol>();
const listeners = new Set<() => void>();
const acceptedBookings = new Map<string, () => void>();
export const criticalOperationActive = () => operations.size > 0;
export const criticalOperationCount = () => operations.size;
export const subscribeCriticalOperations = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export function beginCriticalOperation(): () => void {
  const token = Symbol();
  operations.add(token);
  listeners.forEach(listener => listener());
  return () => {
    if (!operations.delete(token)) return;
    listeners.forEach(listener => listener());
  };
}
export async function duringCriticalOperation<T>(operation: () => Promise<T>): Promise<T> {
  const finish = beginCriticalOperation();
  try { return await operation(); } finally { finish(); }
}

/** Close the successful-Accept → active-booking-read gap without inventing an end time. */
export function holdConfirmedAcceptance(bookingId: string) {
  if (!acceptedBookings.has(bookingId)) acceptedBookings.set(bookingId, beginCriticalOperation());
}
export function resolveConfirmedAcceptance(bookingId: string) {
  acceptedBookings.get(bookingId)?.();
  acceptedBookings.delete(bookingId);
}