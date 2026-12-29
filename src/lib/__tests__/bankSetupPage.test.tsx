import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {BankDetails} from '@/lib/bankSelfService';
const h = vi.hoisted(() => ({ bank: null as BankDetails|null, refetch: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "isolated-worker" } }) }));
vi.mock("@/hooks/useBankDetails", () => ({ useBankDetails: () => ({ bank: h.bank, loading: false, refetch: h.refetch }) }));
vi.mock("@/hooks/usePayoutInfoV1", () => ({ usePayoutInfoV1: () => ({ data: null }) }));
vi.mock("@/lib/payoutV2Status", () => ({ readMyPayoutV2Status: async () => null, canShowPayoutSchedule: () => false, formatIstDateTime: () => "" }));
vi.mock("@/lib/passbookDirectory", () => ({ lookupIfsc: async () => null }));
vi.mock("@/lib/bulkpeWorker", async (original) => ({ ...await original<typeof import('@/lib/bulkpeWorker')>(), makeBulkpeWorkerApi: () => async () => null }));
import AccountDetails from "@/pages/AccountDetails";
beforeEach(() => { localStorage.clear(); h.refetch.mockResolvedValue(null); });
afterEach(cleanup);
function open(path = "/account-details") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><AccountDetails /></MemoryRouter></QueryClientProvider>);
}
describe("existing-worker minimal bank setup", () => {
  const bank:BankDetails = { status: "pending", setup: "registered", canEdit: true, submissionSafe: true, failureReason:null, accountHolderName: "ASHA RAO", accountNumberMasked: "XXXX6789", ifsc: "HDFC0001234", bankName: "HDFC Bank", payoutEligible: false };
  it("shows the bank setup form and keeps existing skip setup navigation", () => {
    h.bank = { ...bank, status: "none", setup: "none" };
    open("/account-details?setup=required");
    expect(screen.getByRole("heading", { name: "Receive your earnings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip for Now" })).toBeInTheDocument();
    expect(screen.queryByText("Payout mode")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save Bank Details" }));
    expect(screen.getByLabelText("Account holder name")).toHaveFocus();
  });
  it("editing leaves masked saved digits blank and Cancel restores the bank summary", () => {
    h.bank = bank; open();
    expect(screen.getByTestId("bank-status")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Bank Account Details" }));
    expect(screen.getByLabelText("Bank account number")).toHaveValue("");
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("");
    expect(screen.queryByTestId("bank-status")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByTestId("bank-status")).toBeInTheDocument();
  });
  it("never opens editing when the server disallows it", () => {
    h.bank = { ...bank, canEdit: false }; open();
    expect(screen.getByRole("button", { name: "Edit Bank Account Details" })).toBeDisabled();
    expect(screen.queryByTestId("bank-form")).not.toBeInTheDocument();
  });
  it('keeps manual and passbook alternatives alongside the inactive verification option',()=>{
    h.bank=bank;open();
    expect(screen.getByTestId('bulkpe-worker-verification')).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Scan Bank Passbook'})).toBeEnabled();
    expect(screen.getByRole('button',{name:'Enter Bank Details Manually'})).toBeEnabled();
    expect(screen.queryByRole('button',{name:'Verify Bank Account — ₹1'})).not.toBeInTheDocument();
  });
  it('does not bypass the secure-bank capability when verification is unavailable',()=>{
    h.bank={...bank,submissionSafe:false};open();
    expect(screen.getByRole('button',{name:'Enter Bank Details Manually'})).toBeDisabled();
    expect(screen.getByRole('button',{name:'Scan Bank Passbook'})).toBeDisabled();
    expect(screen.queryByTestId('bank-form')).not.toBeInTheDocument();
  });
});