import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const v2 = vi.hoisted(() => ({ value: null as unknown }));
const earned = vi.hoisted(() => ({ isError: false }));
vi.mock("@/lib/payoutV2Status", async original => ({ ...await original<typeof import("@/lib/payoutV2Status")>(), readMyPayoutV2Status: () => Promise.resolve(v2.value) }));
vi.mock("@/hooks/useWorkerEarnedTotals", () => ({ useWorkerEarnedTotals: () => ({ data: null, isError: earned.isError }) }));
import { PayoutProgrammeSummary } from "../PayoutProgrammeSummary";

const summary = (successful: number, reserved: number, bank: boolean) => ({
  payoutMode: successful + reserved >= 10 ? "daily" : bank ? "instant" : "held",
  instantSlots: { limit: 10, allocated: successful + reserved, settled: successful, remaining: 10 - successful - reserved },
  today: { dateIst: "2026-12-04", earnedInr: 0, bookings: 0 },
  totalsInr: { awaiting_payout: 212, prepared: 0, processing: 0, paid: 400, failed: 0, held: bank ? 0 : 212 },
  successfulCount: successful, remainingCount: 10 - successful - reserved, reservedCount: reserved, pendingEarningsInr: 212,
  nextSettlement: { batchDateIst: "2026-12-04", cutoffAt: "2026-12-04T14:30:00Z", label: null, timeIst: "20:00:00", estimatedAmountInr: 212, estimated: true },
  bankPayoutsActive: true, readiness: { ready: bank, hasBankDetails: bank, beneficiaryRegistered: bank },
  generatedAt: "2026-12-04T00:00:00Z",
});
const show = (successful: number, reserved: number, bank: boolean, hold: string | null = null) => {
  v2.value = { provider: "cashfree", executionEnabled: true, totals: { paid: 400, processing: 0, held: bank ? 0 : 212, pending: 212, failed: 0, unpaid: 212 }, bankEligible: bank, holdReason: hold, nextExpectedPayout: successful + reserved >= 10 ? "Next daily IMPS cycle" : "After eligible booking completion",
    payoutMode: !bank ? "held" : successful + reserved >= 10 ? "daily" : "instant", successfulInstantCount: successful, reservedCount: reserved, instantLimit: 10, remainingAllowance: 10 - successful - reserved };
  const client = { getSummary: () => Promise.resolve(summary(successful, reserved, bank)) } as never;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PayoutProgrammeSummary accountId="w1" client={client} /></MemoryRouter></QueryClientProvider>);
};

describe("final IMPS card for bank-registered and unregistered workers", () => {
  it("payout balances remain visible when the canonical earnings reader fails", async () => {
    earned.isError = true;
    try {
      show(10, 0, true);
      expect(await screen.findByTestId("pending-earnings")).toHaveTextContent("₹212");
      expect(screen.getByTestId("pending-earnings")).toHaveTextContent("₹400");
      expect(screen.getByTestId("pending-earnings")).toHaveTextContent("Processing");
    } finally { earned.isError = false; }
  });
  for (const bank of [true, false]) {
    for (const successful of [0, 9]) it(`bank=${bank} at ${successful}: instant progress`, async () => {
      show(successful, 0, bank);
      expect(await screen.findByTestId("instant-completed")).toHaveTextContent(bank ? `Used: ${successful}/10 · Remaining: ${10 - successful}` : `${successful} / 10`);
      expect(screen.getByTestId("payout-provider")).toHaveTextContent(bank ? "Bank account (Cashfree)" : "Payout status being checked");
      if (bank) expect(screen.queryByTestId("daily-phase-card")).toBeNull();
      else expect(screen.getByText("On hold")).toBeInTheDocument();
    });
    it(`bank=${bank} at 10: daily 8 PM card`, async () => {
      show(10, 0, bank);
      const card = await screen.findByTestId("daily-phase-card");
      if (bank) expect(card).toHaveTextContent("8:00 PM IST");
      else expect(card).not.toHaveTextContent("8:00 PM IST");
      expect(screen.getByTestId("instant-completed")).toHaveTextContent("10 / 10");
    });
  }
  it("nine successes plus one reserved payout keeps successes at nine and reserves the last slot", async () => {
    show(9, 1, true);
    expect(await screen.findByTestId("instant-completed")).toHaveTextContent("9 / 10");
    expect(screen.getByTestId("daily-phase-card")).toBeInTheDocument();
  });
  it("shows the server hold reason and only the bank-setup action", async () => {
    show(2, 0, false, "Add a bank account to receive earnings.");
    expect(await screen.findByTestId("payout-hold-reason")).toHaveTextContent("Add a bank account to receive earnings.");
    expect(screen.getByRole("button", { name: "Payment Details" })).toBeInTheDocument();
    expect(screen.queryByText(/UPI|RazorpayX/i)).toBeNull();
  });
});
