import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [{ slots: ["07:00"] }], error: null }) }) }) },
}));
vi.mock("@/lib/availabilityGate", () => ({ hasValidSlots: () => true }));

import { OnboardingChecklist } from "@/components/OnboardingChecklist";
import type { BankDetails } from "@/lib/bankSelfService";

const worker = { id: "w1", service_types: ["maid"], selected_community_id: "c1" }; // no raw bank columns
const bank = (setup: BankDetails["setup"], payoutEligible: boolean): BankDetails => ({
  status: "pending", setup, canEdit: true, failureReason: null, accountHolderName: "A",
  accountNumberMasked: "XXXX1234", ifsc: "SBIN0000001", bankName: null, payoutEligible,
});
const show = (b: BankDetails | null) =>
  render(<MemoryRouter><OnboardingChecklist workerId="w1" worker={worker} bank={b} /></MemoryRouter>);

describe("Home setup checklist bank step uses backend bank_eligible", () => {
  it("existing registered worker (bank_verified false) → whole card hidden", () => {
    show(bank("registered", true));
    expect(screen.queryByText("Complete your setup")).toBeNull();
  });
  it("newly registered, eligible from saved state → hidden", () => {
    show(bank("saved", true));
    expect(screen.queryByText("Complete your setup")).toBeNull();
  });
  it("missing bank details → optional add reminder, 3/4", () => {
    show(bank("none", false));
    expect(screen.getByText("Add bank details for payouts")).toBeTruthy();
    expect(screen.getByText(/3\/4/)).toBeTruthy();
  });
  it("pending registration → in progress", () => {
    show(bank("registered", false));
    expect(screen.getByText("Bank registration in progress")).toBeTruthy();
  });
  it("failed registration → correct bank details", () => {
    show(bank("correction", false));
    expect(screen.getByText("Correct bank details")).toBeTruthy();
  });
});
