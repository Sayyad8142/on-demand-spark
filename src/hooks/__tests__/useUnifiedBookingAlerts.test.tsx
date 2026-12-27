import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  listener: null as null | ((a: Record<string, unknown>) => void),
  dismissListener: null as null | ((id: string) => void),
  accepting: new Set<string>(),
  tryAccept: vi.fn(),
  rejectBooking: vi.fn(),
  retireOfferGeneration: vi.fn(),
  invalidateOffer: vi.fn(),
  dismissAlert: vi.fn(),
  markAlertRendered: vi.fn(),
  markAlertOpened: vi.fn(),
  postFallback: vi.fn(async () => true),
  native: { isNative: false, platform: "web" },
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => h.native.isNative, getPlatform: () => h.native.platform },
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const ch = { on: () => ch, subscribe: () => ch };
  return { supabase: { channel: () => ch, removeChannel: vi.fn() } };
});
vi.mock("@/lib/bookingActions", () => ({ tryAccept: h.tryAccept, rejectBooking: h.rejectBooking }));
vi.mock("@/lib/bookingAlertFallback", () => ({ postBookingAlertFallback: h.postFallback }));
vi.mock("@/services/bookingAlertCoordinator", () => ({
  onNewAlert: (fn: (a: Record<string, unknown>) => void) => { h.listener = fn; return () => { h.listener = null; }; },
  onAlertDismissed: (fn: (id: string) => void) => { h.dismissListener = fn; return () => { h.dismissListener = null; }; },
  retireOfferGeneration: h.retireOfferGeneration,
  dismissAlert: h.dismissAlert,
  invalidateOffer: h.invalidateOffer,
  markAlertOpened: h.markAlertOpened,
  markAlertRendered: h.markAlertRendered,
  markAcceptedByMe: vi.fn((id: string) => h.accepting.delete(id)),
  isOwnAcceptance: () => false,
  pruneShownBookings: vi.fn(),
  beginAcceptance: (id: string) => { if (h.accepting.has(id)) return false; h.accepting.add(id); return true; },
  endAcceptance: (id: string) => { h.accepting.delete(id); },
}));

import { toast } from "@/hooks/use-toast";
import { useUnifiedBookingAlerts } from "@/hooks/useUnifiedBookingAlerts";

const future = () => new Date(Date.now() + 60_000).toISOString();

function offer(id: string, timeoutAt = future()) {
  act(() => {
    h.listener?.({ bookingId: id, bookingRequestId: `r-${id}`, custName: "C", community: "x", serviceType: "maid", flatNo: "101", priceInr: 300, timeoutAt });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.accepting.clear();
  h.native.isNative = false;
  h.native.platform = "web";
  (window as unknown as { Capacitor?: unknown }).Capacitor = undefined;
});

describe("useUnifiedBookingAlerts — Accept", () => {
  it('repeated winning acceptance closes the offer without repeating success notification', async () => {
    const refreshed = vi.fn();
    window.addEventListener("bookingAccepted", refreshed);
    const { result } = renderHook(() => useUnifiedBookingAlerts('u1', true, () => true, 'w1'));
    offer('repeat-win'); vi.mocked(toast).mockClear();
    h.tryAccept.mockResolvedValueOnce({ success: true, alreadyAccepted: true });
    await act(async () => { await result.current.accept(); });
    expect(result.current.pending).toBeNull();
    expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Accepting booking…' });
    expect(h.invalidateOffer).not.toHaveBeenCalled();
    expect(refreshed).toHaveBeenCalledOnce();
    window.removeEventListener("bookingAccepted", refreshed);
  });
  it('server closure immediately clears the pending screen state', () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts('u1', true, () => true, 'w1'));
    offer('closed-by-server');
    act(() => h.dismissListener?.('closed-by-server'));
    expect(result.current.pending).toBeNull();
  });
  it('confirmed rejection retires exact generation immediately without invalidating future offers', async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts('u1', true, () => true, 'w1'));
    const at = future();
    offer('reject-confirmed', at);
    h.rejectBooking.mockResolvedValueOnce({ success: true, shouldNotify: false });
    await act(async () => { await result.current.reject(); });
    expect(h.retireOfferGeneration).toHaveBeenCalledWith('reject-confirmed', at);
    expect(h.invalidateOffer).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });
  it('unconfirmed rejection keeps the original deadline and retry option', async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts('u1', true, () => true, 'w1'));
    const at = future();
    offer('reject-network', at);
    h.rejectBooking.mockResolvedValueOnce({ success: false, error: 'network' });
    await act(async () => { await result.current.reject(); });
    expect(result.current.pending?.timeoutAt).toBe(at);
    expect(h.retireOfferGeneration).not.toHaveBeenCalled();
  });
  it("temporary network failure keeps the still-valid offer open and allows retry", async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b1");
    h.tryAccept.mockResolvedValueOnce({ success: false, error: "TypeError: Failed to fetch" });
    await act(async () => { await result.current.accept(); });
    expect(result.current.pending?.id).toBe("b1");
    expect(h.invalidateOffer).not.toHaveBeenCalled();

    h.tryAccept.mockResolvedValueOnce({ success: true });
    await act(async () => { await result.current.accept(); });
    expect(h.tryAccept).toHaveBeenCalledTimes(2);
    expect(result.current.pending).toBeNull();
  });

  it("already taken by someone else → offer closes everywhere", async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b2");
    h.tryAccept.mockResolvedValueOnce({ success: false, error: "Booking already accepted" });
    await act(async () => { await result.current.accept(); });
    expect(h.invalidateOffer).toHaveBeenCalledWith("b2", "r-b2");
    expect(result.current.pending).toBeNull();
  });

  it("expired offer is closed without sending an Accept", async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b3", new Date(Date.now() - 1000).toISOString());
    await act(async () => { await result.current.accept(); });
    expect(h.tryAccept).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });

  it("double tap sends only ONE Accept request", async () => {
    const { result } = renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b4");
    let resolve: ((v: unknown) => void) | undefined;
    h.tryAccept.mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
    await act(async () => {
      const first = result.current.accept();
      const second = result.current.accept();
      await second;
      resolve?.({ success: true });
      await first;
    });
    expect(h.tryAccept).toHaveBeenCalledTimes(1);
  });
});

describe("useUnifiedBookingAlerts — pop-up fallback", () => {
  it("when the Android pop-up fails to open, a backup notification is posted and popup_shown is NOT claimed", async () => {
    h.native.isNative = true;
    h.native.platform = "android";
    const showBookingOverlay = vi.fn(async () => { throw new Error("startForegroundService not allowed"); });
    (window as unknown as { Capacitor: unknown }).Capacitor = { Plugins: { OverlayPlugin: { showBookingOverlay } } };
    renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b5");
    await waitFor(() => expect(h.postFallback).toHaveBeenCalledTimes(1));
    // Home has no in-app offer card, so nothing was displayed — never report it.
    expect(h.markAlertRendered).not.toHaveBeenCalled();
    expect(h.markAlertOpened).not.toHaveBeenCalled();
  });

  it("when the pop-up opens normally, no backup notification is posted", async () => {
    h.native.isNative = true;
    h.native.platform = "android";
    const showBookingOverlay = vi.fn(async () => {});
    (window as unknown as { Capacitor: unknown }).Capacitor = { Plugins: { OverlayPlugin: { showBookingOverlay } } };
    renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b6");
    await waitFor(() => expect(showBookingOverlay).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 10));
    expect(h.postFallback).not.toHaveBeenCalled();
  });

  it("passes the real offer id and server expiry to the pop-up so its countdown is correct", async () => {
    h.native.isNative = true;
    h.native.platform = "android";
    const showBookingOverlay = vi.fn(async (_: { booking: string }) => {});
    (window as unknown as { Capacitor: unknown }).Capacitor = { Plugins: { OverlayPlugin: { showBookingOverlay } } };
    renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    const timeoutAt = new Date(Date.now() + 42_000).toISOString();
    offer("b7", timeoutAt);
    await waitFor(() => expect(showBookingOverlay).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(showBookingOverlay.mock.calls[0][0].booking);
    expect(sent.booking_request_id).toBe("r-b7");
    expect(sent.expires_at).toBe(Math.floor(Date.parse(timeoutAt) / 1000));
  });

  it("an offer that already expired opens no pop-up and stays closed", async () => {
    h.native.isNative = true;
    h.native.platform = "android";
    const showBookingOverlay = vi.fn(async () => {});
    (window as unknown as { Capacitor: unknown }).Capacitor = { Plugins: { OverlayPlugin: { showBookingOverlay } } };
    const { result } = renderHook(() => useUnifiedBookingAlerts("u1", true, () => true, "w1"));
    offer("b8", new Date(Date.now() - 1_000).toISOString());
    await new Promise((r) => setTimeout(r, 10));
    expect(showBookingOverlay).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });
});
