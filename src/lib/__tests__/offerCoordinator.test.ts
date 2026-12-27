import { describe, it, expect, vi, beforeEach } from "vitest";
const recovery = vi.hoisted(() => vi.fn());
const popup = vi.hoisted(() => vi.fn());
const payoutReady = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/payoutBookingGate", () => ({ readPayoutReadyFromServer: payoutReady, payoutAllowsBookings: (v: unknown) => v === true }));
vi.mock('@/lib/verifiedDisplayOffer', () => ({ verifyDisplayOffer: async (a: { timeoutAt?: string; bookingId: string; bookingRequestId?: string }) => {
  const timeoutAt = a.timeoutAt || await recovery(a.bookingId, a.bookingRequestId);
  return timeoutAt && Date.parse(timeoutAt) > Date.now() ? { timeoutAt, remaining: () => Date.parse(timeoutAt) - Date.now() } : null;
} }));
vi.mock("@/integrations/supabase/client", () => {
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { status: "pending", worker_id: null } }) };
  return { supabase: { auth: { getUser: async () => ({ data: { user: null } }) }, from: () => q } };
});
vi.mock("@/lib/bookingAck", () => ({ rememberAckToken: vi.fn(), forgetAckToken: vi.fn(), ackBookingDelivery: vi.fn(async () => {}) }));
vi.mock("@/lib/fcmAckTracker", () => ({ resolveFcmOffer: popup }));
vi.mock("@/lib/bookingAlertFallback", () => ({ clearBookingAlertFallback: vi.fn() }));
vi.mock("@/lib/scheduledBookingGuards", () => ({ canShowWorkerBookingOffer: () => true, isBeforeScheduledDispatchWindow: () => false, logScheduledOfferDecision: vi.fn() }));
import { processIncomingBooking, getCurrentAlert, dismissAlert, clearAlertState, onNewAlert, retireOfferGeneration } from "@/services/bookingAlertCoordinator";
const offer = (id: string, timeoutAt: string) => ({ bookingId: id, bookingRequestId: `r-${id}`, custName: "C", community: "x", serviceType: "maid", flatNo: "1", priceInr: 1, source: "fcm" as const, timeoutAt });
beforeEach(() => { clearAlertState(); localStorage.clear(); recovery.mockReset(); popup.mockClear(); payoutReady.mockReset(); payoutReady.mockResolvedValue(true); vi.useRealTimers(); });
describe("coordinator generation dedupe", () => {
  it('shows a valid offer without consulting bank readiness', async () => {
    payoutReady.mockResolvedValue(false);
    expect(await processIncomingBooking(offer('no-payout', new Date(Date.now() + 30_000).toISOString()))).toBe(true);
    expect(getCurrentAlert()?.bookingId).toBe('no-payout');
    expect(payoutReady).not.toHaveBeenCalled();
  });
  it('undated realtime offer recovers exact server expiry without inventing a TTL', async () => {
    const deadline = new Date(Date.now() + 23_000).toISOString();
    recovery.mockResolvedValue(deadline);
    const incoming = { ...offer('recover', ''), timeoutAt: undefined };
    expect(await processIncomingBooking(incoming)).toBe(true);
    expect(recovery).toHaveBeenCalledWith('recover', 'r-recover');
    expect(getCurrentAlert()?.timeoutAt).toBe(deadline);
  });
  it('unavailable authoritative expiry cannot show an undated offer', async () => {
    recovery.mockResolvedValue(null);
    expect(await processIncomingBooking({ ...offer('no-expiry', ''), timeoutAt: undefined })).toBe(false);
    expect(getCurrentAlert()).toBeNull();
  });
  it.each(['rejected', 'cancelled', 'timed_out', 'expired'])('closed %s request never shows', async requestStatus => {
    expect(await processIncomingBooking({ ...offer(`closed-${requestStatus}`, new Date(Date.now() + 60_000).toISOString()), requestStatus })).toBe(false);
  });
  it('coordinator delivery is not visible-popup evidence', async () => {
    expect(await processIncomingBooking({ ...offer('not-rendered', new Date(Date.now() + 60_000).toISOString()), source: 'heartbeat' })).toBe(true);
    await Promise.resolve();
    expect(popup).not.toHaveBeenCalledWith('not-rendered', 'popup_shown');
  });
  it("closed request does not permanently suppress later same-row re-offer", async () => {
    const now = Date.now();
    const first = offer("closed-generation", new Date(now + 10000).toISOString());
    expect(await processIncomingBooking(first)).toBe(true);
    retireOfferGeneration(first.bookingId, first.timeoutAt);
    expect(await processIncomingBooking(offer(first.bookingId, new Date(now + 70000).toISOString()))).toBe(true);
  });
  it("delayed old closure cannot close newer generation", async () => {
    const now = Date.now();
    const latest = offer("delayed-close", new Date(now + 70000).toISOString());
    expect(await processIncomingBooking(latest)).toBe(true);
    retireOfferGeneration(latest.bookingId, new Date(now + 10000).toISOString());
    expect(getCurrentAlert()?.timeoutAt).toBe(latest.timeoutAt);
  });
  it("duplicate deliveries show once even when concurrent", async () => {
    const incoming = offer("duplicate", new Date(Date.now() + 60000).toISOString());
    const listener = vi.fn(); const off = onNewAlert(listener);
    expect((await Promise.all([processIncomingBooking(incoming), processIncomingBooking({ ...incoming })])).filter(Boolean)).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1); off();
  });
  it("same request re-offer is shown after previous deadline expires", async () => {
    const now = Date.now(); vi.useFakeTimers(); vi.setSystemTime(now);
    expect(await processIncomingBooking(offer("reoffer", new Date(now + 10000).toISOString()))).toBe(true);
    vi.setSystemTime(now + 11000);
    expect(await processIncomingBooking(offer("reoffer", new Date(now + 71000).toISOString()))).toBe(true);
    expect(getCurrentAlert()?.timeoutAt).toBe(new Date(now + 71000).toISOString()); vi.useRealTimers();
  });
  it("later server retry replaces the same booking generation; delayed original stays suppressed", async () => {
    const now = Date.now();
    const first = offer("live", new Date(now + 60000).toISOString());
    const retry = { ...first, timeoutAt: new Date(now + 120000).toISOString(), deliveryRetry: true };
    expect(await processIncomingBooking(first)).toBe(true);
    expect(await processIncomingBooking(retry)).toBe(true);
    expect(getCurrentAlert()?.timeoutAt).toBe(retry.timeoutAt);
    expect(await processIncomingBooking(first)).toBe(false);
    expect(getCurrentAlert()?.timeoutAt).toBe(retry.timeoutAt);
    dismissAlert("live");
  });
});
it('opening an FCM notification is not a new device receipt', async () => {
  const { ackBookingDelivery } = await import('@/lib/bookingAck');
  vi.mocked(ackBookingDelivery).mockClear();
  await processIncomingBooking({ ...offer('tap-only', new Date(Date.now() + 60000).toISOString()), receiptObserved: false });
  await vi.dynamicImportSettled();
  expect(ackBookingDelivery).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'push_received' }));
});
