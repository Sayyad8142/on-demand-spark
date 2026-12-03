import { describe, it, expect } from "vitest";
import { parseUpiProgramme, upiReminder } from "@/lib/upiPayoutPolicy";

const raw = (p: Record<string, unknown>) => ({ upi_programme: { enabled: true, provider: "razorpayx", limit: 5, successful_count: 3, remaining_count: 2, upi_status: "verified", masked_upi_id: "ra****@okaxis", ...p } });

describe("UPI payout policy display", () => {
  it("stays hidden when the app switch is off", () => expect(parseUpiProgramme(raw({}), false)).toBeNull());
  it("stays hidden when the backend does not report the policy", () => {
    expect(parseUpiProgramme({}, true)).toBeNull();
    expect(parseUpiProgramme(raw({ enabled: false }), true)).toBeNull();
    expect(parseUpiProgramme(raw({ provider: "cashfree" }), true)).toBeNull();
  });
  it("rejects malformed counts", () => expect(parseUpiProgramme(raw({ remaining_count: -1 }), true)).toBeNull());
  it("uses server counts only", () => expect(parseUpiProgramme(raw({}), true)).toMatchObject({ limit: 5, used: 3, remaining: 2 }));
  it("reminds after the 3rd and 4th payout", () => {
    expect(upiReminder(parseUpiProgramme(raw({ successful_count: 2, remaining_count: 3 }), true)!, false)).toBe("none");
    expect(upiReminder(parseUpiProgramme(raw({}), true)!, false)).toBe("add_bank");
    expect(upiReminder(parseUpiProgramme(raw({ successful_count: 4, remaining_count: 1 }), true)!, false)).toBe("add_bank");
  });
  it("shows completion after the 5th payout without a ready bank", () => {
    const v = parseUpiProgramme(raw({ successful_count: 5, remaining_count: 0 }), true)!;
    expect(upiReminder(v, false)).toBe("completed");
    expect(upiReminder(v, true)).toBe("none");
  });
});
