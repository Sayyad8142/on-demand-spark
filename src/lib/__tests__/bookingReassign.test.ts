import { describe, it, expect, vi, beforeEach } from "vitest";

const verify = vi.fn();
vi.mock("@/lib/customerCancellation", () => ({ verifyCancellationSignal: (...a: unknown[]) => verify(...a) }));
vi.mock("@/services/bookingAlertCoordinator", () => ({ dismissAlert: vi.fn() }));
vi.mock("@/lib/alertOverlay", () => ({ stopAlertOverlay: vi.fn() }));
vi.mock("@/services/overlay", () => ({ getOverlayBridge: () => ({ hideOverlay: () => Promise.resolve() }) }));
vi.mock("sonner", () => ({ toast: vi.fn() }));

import { handleBookingReassigned } from "@/lib/bookingReassign";
import { toast } from "sonner";

const ID = "11111111-2222-4333-8444-555555555555";

describe("reassignment push", () => {
  beforeEach(() => { verify.mockReset(); vi.mocked(toast).mockClear(); });

  it("never clears the booking itself; it asks the server first", async () => {
    const seen: Event[] = [];
    const l = (e: Event) => seen.push(e);
    window.addEventListener("bookingReassigned", l);
    verify.mockResolvedValue({ kind: "active" });
    handleBookingReassigned(ID, "fcm");
    await vi.waitFor(() => expect(verify).toHaveBeenCalledWith(ID, "reassign:fcm"));
    expect(seen).toHaveLength(0);
    expect(toast).not.toHaveBeenCalled();
    window.removeEventListener("bookingReassigned", l);
  });

  it("shows the message only after the server confirms the reassignment", async () => {
    verify.mockResolvedValue({ kind: "reassigned" });
    handleBookingReassigned("22222222-2222-4333-8444-555555555555", "native");
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  });
});
