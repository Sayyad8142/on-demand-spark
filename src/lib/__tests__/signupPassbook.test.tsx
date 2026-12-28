import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
const h = vi.hoisted(() => ({ scan: vi.fn(), lookup: vi.fn(), otp: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/passbookScan", () => ({ hasNativePassbookScanner: () => true, scanPassbook: h.scan }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn().mockResolvedValue({ data: { collect_worker_upi: false }, error: null }), auth: { signInWithOtp: h.otp } } }));
vi.mock("@/components/CommunityPicker", () => ({ CommunityPicker: ({ onChange }: { onChange: (value: string) => void }) => <select aria-label="Community" onChange={e => onChange(e.target.value)}><option value="">Choose</option><option value="phf">PHF</option></select> }));
vi.mock("@/lib/passbookDirectory", () => ({ lookupIfsc: h.lookup }));
vi.mock('@/hooks/usePayoutOnboardingConfig', () => ({ usePayoutOnboardingConfig: () => ({ data: { collect_worker_upi: false, bank_required: false, execution_enabled: false, message: 'RazorpayX service renewal pending' } }) }));
import {SignupBankOnboarding} from '@/components/bank/SignupBankOnboarding';
import {makeOnboardingReviewTransport,makeBankReviewTransport,REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
const fields = { holder: "Asha Rao", account: "123456789012", ifsc: "HDFC0001234", bankName: "HDFC Bank", confidence: { account: "high" as const } };
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); h.lookup.mockResolvedValue(null); h.scan.mockResolvedValue(fields); });
afterEach(cleanup);
async function open() {
  const view=render(<QueryClientProvider client={new QueryClient()}><SignupBankOnboarding accountId={REVIEW_ACCOUNT} applicant={{fullName:'Asha Rao',services:['maid'],community:'phf'}} onboardingApi={makeOnboardingReviewTransport()} verificationApi={makeBankReviewTransport('disabled',[],true)} onCompleted={vi.fn()}/></QueryClientProvider>);
  const input = (id:string)=>{const element=view.container.querySelector<HTMLInputElement>(`#${id}`);if(!element)throw new Error(id);return element;};
  fireEvent.click(await screen.findByRole('button',{name:/^Add Bank Account/}));
  return input;
}
describe("new-worker passbook review", () => {
  it("combined signup opens scanner and manual fields without UPI ID", async () => {
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Choose another bank option" }));
    fireEvent.click(screen.getByRole("button", { name: /^Add Bank Account/ }));
    expect(input("bank-holder")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take Photo" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /UPI/ })).not.toBeInTheDocument();
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("UPI signup opens a guarded screen without bankless progression", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Choose another bank option" }));
    fireEvent.click(screen.getByRole("button", { name: "Verify Now" }));
    await screen.findByText('UPI bank verification is temporarily unavailable. Please add your bank account manually.');
    expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /^Account Number$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skip for now" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send OTP" })).not.toBeInTheDocument();
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("refreshes automatic branch metadata after an IFSC correction in registration", async () => {
    h.lookup.mockImplementation(async (ifsc: string) => ifsc === "HDFC0001234" ? { ifsc, bank: "HDFC Bank", branch: "FIRST ROAD" } : ifsc === "SBIN0004321" ? { ifsc, bank: "State Bank of India", branch: "SECOND ROAD" } : null);
    const input = await open();
    fireEvent.change(input("bank-ifsc"), { target: { value: "HDFC0001234" } });
    await waitFor(() => expect(input("bank-branch")).toHaveValue("FIRST ROAD"));
    fireEvent.change(input("bank-ifsc"), { target: { value: "SBIN0004321" } });
    await waitFor(() => expect(input("bank-name")).toHaveValue("State Bank of India"));
    expect(input("bank-branch")).toHaveValue("SECOND ROAD");
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("keeps review-highlighted copied confirmation and shows mismatch after account changes", async () => {
    h.scan.mockResolvedValue({ ...fields, confidence: { account: "review" } });
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Upload from Gallery" }));
    await waitFor(() => expect(input("bank-account")).toHaveValue(fields.account));
    expect(input("bank-confirm")).toHaveValue(fields.account);
    expect(input("bank-account")).toHaveAttribute("aria-describedby", "bank-account-review");
    fireEvent.change(input("bank-account"), { target: { value: "009876543210" } });
    expect(input("bank-confirm")).toHaveValue(fields.account);
    expect(screen.getByRole("button", { name: "Save & Continue" })).toBeDisabled();
    expect(input("bank-confirm-error")).toHaveTextContent("Account numbers do not match");
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("preserves confirmation typed during recognition in registration", async () => {
    let resolve: (value: typeof fields) => void = () => {};
    h.scan.mockReturnValue(new Promise(r => { resolve = r; }));
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Upload from Gallery" }));
    fireEvent.change(input("bank-confirm"), { target: { value: "009876543210" } });
    resolve(fields);
    await waitFor(() => expect(input("bank-account")).toHaveValue(fields.account));
    expect(input("bank-confirm")).toHaveValue("009876543210");
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("fills both account fields locally and continues after review", async () => {
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Upload from Gallery" }));
    await waitFor(() => expect(input("bank-account")).toHaveValue(fields.account));
    expect(input("bank-holder")).toHaveValue(fields.holder);
    expect(input("bank-ifsc")).toHaveValue(fields.ifsc);
    expect(input("bank-name")).toHaveValue(fields.bankName);
    expect(input("bank-confirm")).toHaveValue(fields.account);
    fireEvent.click(screen.getByRole("button", { name: "Save & Continue" }));
    expect(await screen.findByRole('button',{name:'Complete registration'})).toBeInTheDocument();
    expect(h.otp).not.toHaveBeenCalled();
    const saved = JSON.stringify(localStorage);
    expect(saved).not.toContain(fields.account);
    expect(saved).not.toContain(fields.ifsc);
  });
  it("preserves manual entries and prevents leaving the bank step during OCR", async () => {
    let resolve: (value: typeof fields) => void = () => {};
    h.scan.mockReturnValue(new Promise(r => { resolve = r; }));
    const input = await open();
    fireEvent.change(input("bank-holder"), { target: { value: "Manual Name" } });
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    expect(screen.getByRole("button", { name: "Save & Continue" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Choose another bank option" }));
    expect(screen.getByRole("button", { name: "Take Photo" })).toBeInTheDocument();
    resolve(fields);
    await waitFor(() => expect(input("bank-account")).toHaveValue(fields.account));
    expect(input("bank-holder")).toHaveValue("Manual Name");
    expect(input("bank-confirm")).toHaveValue(fields.account);
  });
  it("preserves confirmation and disables continuation after the scanned account is edited", async () => {
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    await waitFor(() => expect(input("bank-confirm")).toHaveValue(fields.account));
    fireEvent.change(input("bank-account"), { target: { value: "987654321012" } });
    expect(input("bank-confirm")).toHaveValue(fields.account);
    expect(screen.getByRole("button", { name: "Save & Continue" })).toBeDisabled();
    expect(input("bank-confirm-error")).toHaveTextContent("Account numbers do not match");
    expect(h.toast).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Upload from Gallery" })).toBeInTheDocument();
  });
  it("keeps an account manually typed during recognition", async () => {
    let resolve: (value: typeof fields) => void = () => {};
    h.scan.mockReturnValue(new Promise(r => { resolve = r; }));
    const input = await open();
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    fireEvent.change(input("bank-account"), { target: { value: "009876543210" } });
    resolve(fields);
    await waitFor(() => expect(input("bank-ifsc")).toHaveValue(fields.ifsc));
    expect(input("bank-account")).toHaveValue("009876543210");
    expect(input("bank-confirm")).toHaveValue("");
    expect(h.otp).not.toHaveBeenCalled();
  });
  it("cannot proceed with missing bank details and has no UPI ID", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Skip for now" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /UPI/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save & Continue" })).toBeDisabled();
    expect(h.otp).not.toHaveBeenCalled();
  });
});
