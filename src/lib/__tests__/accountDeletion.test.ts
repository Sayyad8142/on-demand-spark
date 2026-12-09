import { describe, expect, it, vi } from "vitest";
import { parseAccountDeletionOutcome, readMyAccountDeletionStatus, requestMyAccountDeletion } from "../accountDeletion";

const response = (data: unknown, error: { message?: string; code?: string } | null = null) => Promise.resolve({ data, error });

describe("authenticated account deletion requests", () => {
  it("reports a submitted request as pending, never as deleted", () => {
    expect(parseAccountDeletionOutcome({ success: true, outcome: "requested", status: "pending" }, null))
      .toEqual({ kind: "pending", status: "pending", alreadyRequested: false });
  });

  it("protects active bookings and outstanding earnings with distinct states", () => {
    expect(parseAccountDeletionOutcome({ success: false, error: "active_booking" }, null))
      .toEqual({ kind: "error", error: "active_booking" });
    expect(parseAccountDeletionOutcome({ success: false, error: "outstanding_earnings" }, null))
      .toEqual({ kind: "error", error: "outstanding_earnings" });
  });

  it("does not claim success for a missing server contract or malformed reply", () => {
    expect(parseAccountDeletionOutcome(null, { code: "PGRST202" })).toEqual({ kind: "error", error: "unavailable" });
    expect(parseAccountDeletionOutcome({ success: true }, null)).toEqual({ kind: "error", error: "unknown" });
  });

  it("sends no account identifier and coalesces a double tap", async () => {
    const call = vi.fn(() => response({ success: true, outcome: "requested", status: "pending" }));
    const [a, b] = await Promise.all([requestMyAccountDeletion(call), requestMyAccountDeletion(call)]);
    expect(a).toEqual(b);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith("request_worker_account_deletion");
  });

  it("reads only the current account's server-owned status", async () => {
    const call = vi.fn(() => response({ success: true, status: "approved" }));
    await expect(readMyAccountDeletionStatus(call)).resolves.toBe("approved");
    expect(call).toHaveBeenCalledWith("get_my_worker_account_deletion_status");
  });
});
