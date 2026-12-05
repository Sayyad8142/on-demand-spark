import { describe, it, expect } from "vitest";
import { workerPayoutStatus } from "@/lib/payoutStatusExplain";

describe("workerPayoutStatus", () => {
  it("paid only with server paid_at", () => {
    expect(workerPayoutStatus("paid", "2026-12-05T10:00:00Z")).toBe("paid");
    expect(workerPayoutStatus("paid", null)).toBe("processing");
  });
  it("maps processing, scheduled, awaiting and failed", () => {
    expect(workerPayoutStatus("initiating", null)).toBe("processing");
    expect(workerPayoutStatus("prepared", null)).toBe("scheduled");
    expect(workerPayoutStatus("awaiting_payout", null)).toBe("awaiting");
    expect(workerPayoutStatus("failed", null, "IMPS timeout")).toBe("failed");
  });
  it("maps held reasons", () => {
    expect(workerPayoutStatus("held", null, "No bank account")).toBe("bank_required");
    expect(workerPayoutStatus("held", null, "Beneficiary registration pending")).toBe("registration_pending");
    expect(workerPayoutStatus("held", null, null)).toBe("under_review");
    expect(workerPayoutStatus("failed", null, "Correct your bank details.")).toBe("bank_required");
  });
});
