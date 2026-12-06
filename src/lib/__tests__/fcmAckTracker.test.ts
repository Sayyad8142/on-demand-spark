import { beforeEach, describe, expect, it, vi } from "vitest";

const report = vi.hoisted(() => vi.fn());
vi.mock("@/lib/missedBookingDiagnostics", () => ({ reportMissedBooking: report }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser: vi.fn(async () => ({ data: { user: null } })) }, from: vi.fn() },
}));

import { clearFcmOfferTracking, resolveFcmOffer, trackFcmOffer } from "@/lib/fcmAckTracker";

describe("FCM timeout generations", () => {
  beforeEach(() => {
    clearFcmOfferTracking();
    report.mockReset();
    vi.useFakeTimers();
  });

  it("resolving a delayed original does not clear the newer same-request retry", async () => {
    const first = new Date(Date.now() + 30_000).toISOString();
    const retry = new Date(Date.now() + 90_000).toISOString();
    trackFcmOffer("booking", "request", first);
    trackFcmOffer("booking", "request", retry);
    resolveFcmOffer("booking", "dismissed", "request", first);
    await vi.advanceTimersByTimeAsync(20_100);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0]).toMatchObject({ bookingId: "booking", bookingRequestId: "request" });
    expect(report.mock.calls[0][0].extra.offer_deadline).toBe(retry);
    clearFcmOfferTracking();
    vi.useRealTimers();
  });

  it("exact duplicate tracking creates no extra timeout report", async () => {
    const deadline = new Date(Date.now() + 30_000).toISOString();
    trackFcmOffer("booking", "request", deadline);
    trackFcmOffer("booking", "request", deadline);
    resolveFcmOffer("booking", "popup_shown", "request", deadline);
    await vi.advanceTimersByTimeAsync(20_100);
    expect(report).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
