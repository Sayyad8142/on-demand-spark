import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const v2 = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/payoutV2Status", () => ({ readMyPayoutV2Status: () => Promise.resolve(v2.value) }));
import { PayoutProgrammeSummary } from "../PayoutProgrammeSummary";

const summary = (n: number, bank: boolean) => ({
  payoutMode: n >= 5 ? "daily" : "instant", instantSlots: { limit: 5, allocated: n, settled: n, remaining: 5 - n },
  today: { dateIst: "2026-12-04", earnedInr: 0, bookings: 0 },
  totalsInr: { awaiting_payout: 212, prepared: 0, processing: 0, paid: 400, failed: 0, held: 0 },
  successfulCount: n, remainingCount: 5 - n, reservedCount: 0, pendingEarningsInr: 212,
  nextSettlement: { batchDateIst: "2026-12-04", cutoffAt: "2026-12-04T14:30:00Z", label: null, timeIst: "20:00:00", estimatedAmountInr: 212, estimated: true },
  bankPayoutsActive: true, readiness: { ready: bank, hasBankDetails: bank, beneficiaryRegistered: bank },
  upiProgramme: null, generatedAt: "2026-12-04T00:00:00Z",
});
const show = (n: number, bank: boolean, upi: boolean, hold: string | null = null) => {
  v2.value = { maskedUpiId: upi ? "a••@ybl" : null, bankEligible: bank, holdReason: hold, nextExpectedPayout: n >= 5 ? "Today 8:00 PM" : "Right after your next booking",
    payoutMode: n >= 5 ? "daily" : "instant", successfulInstantCount: n, instantLimit: 5, remainingAllowance: 5 - n };
  const client = { getSummary: () => Promise.resolve(summary(n, bank)) } as never;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PayoutProgrammeSummary accountId="w1" client={client} /></MemoryRouter></QueryClientProvider>);
};
const workers = [["Cashfree-only", true, false, "Bank account (Cashfree)"], ["RazorpayX-only", false, true, "UPI ID (RazorpayX)"], ["both-method", true, true, "Bank account (Cashfree)"]] as const;

describe("payout card per worker type and counter", () => {
  for (const [name, bank, upi, provider] of workers) {
    for (const n of [0, 4]) it(`${name} at ${n}: instant card, not daily`, async () => {
      show(n, bank, upi);
      expect(await screen.findByTestId("instant-completed")).toHaveTextContent(`${n} / 5`);
      expect(screen.getByTestId("instant-remaining")).toHaveTextContent(String(5 - n));
      expect(screen.getByTestId("payout-provider")).toHaveTextContent(provider);
      expect(screen.queryByTestId("daily-phase-card")).toBeNull();
    });
    it(`${name} at 5: daily 8 PM card, no bank demand for UPI`, async () => {
      show(5, bank, upi);
      expect(await screen.findByTestId("daily-phase-card")).toHaveTextContent("8:00 PM IST");
      expect(screen.getByTestId("payout-provider")).toHaveTextContent(provider);
      expect(screen.queryByText(/Add (your )?bank/i)).toBeNull();
    });
  }
  it("shows the server hold reason verbatim", async () => {
    show(2, false, true, "Instant UPI payouts are not active yet.");
    expect(await screen.findByTestId("payout-hold-reason")).toHaveTextContent("Instant UPI payouts are not active yet.");
  });
});
