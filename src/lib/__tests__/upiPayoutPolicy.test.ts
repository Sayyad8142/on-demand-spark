import { describe, expect, it } from "vitest";
import { formatIstTime, parseUpiProgramme, upiReminder, upiState } from "@/lib/upiPayoutPolicy";
import { parsePayoutV2Status } from "@/lib/payoutV2Status";

const raw = (u: Record<string, unknown> = {}) => ({ upi_instant: { limit: 5, successful: 3, reserved: 0, remaining: 2, live: false, ...u } });

describe("UPI instant programme (contract rev. 3 Dec 2026)", () => {
  it("shows automatically from the backend block, no app switch", () => expect(parseUpiProgramme(raw())).toMatchObject({ limit: 5, used: 3, remaining: 2, live: false }));
  it("hides when the block is missing or malformed", () => {
    expect(parseUpiProgramme({})).toBeNull();
    expect(parseUpiProgramme(raw({ remaining: -1 }))).toBeNull();
    expect(parseUpiProgramme(raw({ limit: 0 }))).toBeNull();
    expect(parseUpiProgramme(raw({ live: "yes" }))).toBeNull();
  });
  it("uses the server limit, never a hardcoded 10", () => expect(parseUpiProgramme(raw({ limit: 7, successful: 1, remaining: 6 }))!.limit).toBe(7));
  it("existing UPI worker: reminders after the 3rd and 4th payout", () => {
    expect(upiReminder(parseUpiProgramme(raw({ successful: 2, remaining: 3 }))!, false)).toBe("none");
    expect(upiReminder(parseUpiProgramme(raw())!, false)).toBe("add_bank");
    expect(upiReminder(parseUpiProgramme(raw({ successful: 4, remaining: 1 }))!, false)).toBe("add_bank");
  });
  it("exhausted allowance shows completed; registered bank shows nothing", () => {
    const v = parseUpiProgramme(raw({ successful: 5, remaining: 0 }))!;
    expect(upiReminder(v, false)).toBe("completed");
    expect(upiReminder(v, true)).toBe("none");
  });
  it("distinguishes not added, saved-pending, active and invalid UPI; never verified", () => {
    expect(upiState(null, false)).toBe("not_added");
    expect(upiState("a••••@okaxis", false)).toBe("saved_pending_activation");
    expect(upiState("a••••@okaxis", true)).toBe("active");
    expect(upiState("a••••@okaxis", true, true)).toBe("invalid");
  });
  it("formats the server daily time (19:00 → 7:00 PM)", () => {
    expect(formatIstTime("19:00:00")).toBe("7:00 PM");
    expect(formatIstTime("20:00:00")).toBe("8:00 PM");
    expect(formatIstTime("bad")).toBeNull();
  });
  it("reads UPI execution state from payout status", () => {
    const base = { payout_mode: "held", next_scheduled_payout_at: "2026-12-03T13:30:00Z", totals: { paid: 0, processing: 0, held: 0, pending: 0, failed: 0, unpaid: 0 }, successful_instant_count: 0, instant_limit: 5, remaining_allowance: 5 };
    expect(parsePayoutV2Status({ ...base, upi_execution_enabled: false })!.upiExecutionEnabled).toBe(false);
    expect(parsePayoutV2Status({ ...base, upi_execution_enabled: true })!.upiExecutionEnabled).toBe(true);
  });
});
