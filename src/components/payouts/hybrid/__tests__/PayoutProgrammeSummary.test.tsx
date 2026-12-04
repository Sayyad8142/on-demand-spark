import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const v2 = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/payoutV2Status", () => ({ readMyPayoutV2Status: () => Promise.resolve(v2.value) }));
import { PayoutProgrammeSummary } from "../PayoutProgrammeSummary";

const summary = (bank: boolean) => ({
  payoutMode: "instant", instantSlots: { limit: 5, allocated: 2, settled: 2, remaining: 3 },
  today: { dateIst: "2026-12-04", earnedInr: 0, bookings: 0 },
  totalsInr: { awaiting_payout: 212, prepared: 0, processing: 0, paid: 400, failed: 0, held: 0 },
  successfulCount: 2, remainingCount: 3, reservedCount: 0, pendingEarningsInr: 212, nextSettlement: null, bankPayoutsActive: true,
  readiness: { ready: bank, hasBankDetails: bank, beneficiaryRegistered: bank },
  upiProgramme: { limit: 5, used: 2, reserved: 0, remaining: 3, live: true }, generatedAt: "2026-12-04T00:00:00Z",
});
const show = (bank: boolean) => {
  v2.value = { maskedUpiId: "a••@ybl", bankEligible: bank, holdReason: null, nextExpectedPayout: "" };
  const client = { getSummary: () => Promise.resolve(summary(bank)) } as never;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PayoutProgrammeSummary accountId="w1" client={client} /></MemoryRouter></QueryClientProvider>);
};

describe("payout routing display", () => {
  it("UPI-only worker sees server UPI counter and RazorpayX method", async () => {
    show(false);
    expect(await screen.findByTestId("upi-used")).toHaveTextContent("2 / 5");
    expect(await screen.findByText(/UPI ID \(RazorpayX\)/)).toBeInTheDocument();
  });
  it("Cashfree bank takes priority over UPI", async () => {
    show(true);
    expect(await screen.findByText(/Bank account \(Cashfree\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("upi-payout-policy")).toBeNull();
  });
});
