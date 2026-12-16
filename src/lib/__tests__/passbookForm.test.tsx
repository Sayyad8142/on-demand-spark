import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ scan: vi.fn(), submit: vi.fn() }));
vi.mock("@/lib/passbookScan", () => ({ hasNativePassbookScanner: () => true, scanPassbook: mocks.scan }));
vi.mock("@/lib/bankSelfService", () => ({ submitMyBankDetails: mocks.submit, SUBMIT_BANK_ERRORS: { unavailable: "Could not reach Didi Now. Please try again." } }));
import { BankDetailsForm } from "@/components/bank/BankDetailsForm";

const fields = { holder: "Asha Rao", account: "123456789012", ifsc: "HDFC0001234", bankName: "HDFC Bank" };
beforeEach(() => { vi.clearAllMocks(); mocks.scan.mockResolvedValue(fields); mocks.submit.mockResolvedValue({ ok: true }); });
afterEach(cleanup);

describe("scan review and bank submission", () => {
  const existing = { status: "pending" as const, setup: "registered" as const, canEdit: true, failureReason: null, accountHolderName: "Old Name", accountNumberMasked: "XXXX9012", ifsc: "SBIN0001234", bankName: "State Bank" };
  it("editing never copies a masked account into either account input", () => {
    render(<BankDetailsForm initialBank={existing} onSubmitted={vi.fn()} />);
    expect(screen.getByLabelText("Bank account number")).toHaveValue("");
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("");
    expect(screen.getByLabelText("Account holder name")).toHaveValue("Old Name");
  });
  it("a new photo replaces untouched old fields and saves only the reviewed new account", async () => {
    const done = vi.fn(); render(<BankDetailsForm initialBank={existing} onSubmitted={done} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    await waitFor(() => expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(mocks.submit).toHaveBeenCalledWith({ ...fields, confirmation: fields.account });
  });
  it("failed update retains the correction and supports an explicit retry", async () => {
    mocks.submit.mockResolvedValueOnce({ ok: false, error: "unavailable" }).mockResolvedValueOnce({ ok: true, bank: existing });
    const done = vi.fn(); render(<BankDetailsForm initialBank={existing} onSubmitted={done} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    await waitFor(() => expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account);
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(done).toHaveBeenCalledWith(existing));
    expect(mocks.submit).toHaveBeenCalledTimes(2);
  });
  const scan = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    await waitFor(() => expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account));
  };
  it("fills both account inputs and submits the reviewed scanned values", async () => {
    const done = vi.fn(); render(<BankDetailsForm onSubmitted={done} />);
    await scan();
    expect(screen.getByLabelText("Confirm account number")).toHaveValue(fields.account);
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(mocks.submit).toHaveBeenCalledWith({ ...fields, confirmation: fields.account });
  });
  it("clears confirmation after a manual account edit and submits only matching corrected values", async () => {
    const done = vi.fn(); render(<BankDetailsForm onSubmitted={done} />);
    await scan();
    fireEvent.change(screen.getByLabelText("Bank account number"), { target: { value: "987654321012" } });
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(screen.getByText("Account numbers do not match")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Confirm account number"), { target: { value: "987654321012" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(mocks.submit).toHaveBeenCalledWith({ ...fields, account: "987654321012", confirmation: "987654321012" });
  });
  it("leaves manual entry usable during scan and preserves newly typed data", async () => {
    let resolve: (value: typeof fields) => void = () => {};
    mocks.scan.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    fireEvent.change(screen.getByLabelText("Account holder name"), { target: { value: "Manual Name" } });
    resolve(fields);
    await waitFor(() => expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account));
    expect(screen.getByLabelText("Account holder name")).toHaveValue("Manual Name");
    expect(mocks.scan).toHaveBeenCalledOnce();
  });
  it("does not turn OCR into bank verification when Admin submission is unavailable", async () => {
    mocks.submit.mockResolvedValue({ ok: false, error: "unavailable" });
    const done = vi.fn(); render(<BankDetailsForm onSubmitted={done} />);
    await scan();
    fireEvent.change(screen.getByLabelText("Confirm account number"), { target: { value: fields.account } });
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledOnce());
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account);
  });
  it("preserves an account typed while OCR is running rather than using a stale empty value", async () => {
    let resolve: (value: typeof fields) => void = () => {};
    mocks.scan.mockReturnValue(new Promise(r => { resolve = r; }));
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    fireEvent.change(screen.getByLabelText("Bank account number"), { target: { value: "009876543210" } });
    resolve(fields);
    await waitFor(() => expect(screen.getByLabelText("IFSC code")).toHaveValue(fields.ifsc));
    expect(screen.getByLabelText("Bank account number")).toHaveValue("009876543210");
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("");
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("shows the extracted branch without sending it to bank registration", async () => {
    mocks.scan.mockResolvedValue({ ...fields, branch: "TEST ROAD" });
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    await scan();
    expect(screen.getByLabelText("Branch name")).toHaveValue("TEST ROAD");
    expect(mocks.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledOnce());
    expect(mocks.submit).toHaveBeenCalledWith({ ...fields, confirmation: fields.account });
  });
  it("keeps typed bank values when scanning fails", async () => {
    mocks.scan.mockRejectedValue(new Error("scan_failed"));
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Bank account number"), { target: { value: fields.account } });
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Take Photo" })).not.toBeDisabled());
    expect(screen.getByLabelText("Bank account number")).toHaveValue(fields.account);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("cannot scan or submit again while reviewed details are being saved", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.submit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    await scan();
    fireEvent.change(screen.getByLabelText("Confirm account number"), { target: { value: fields.account } });
    fireEvent.click(screen.getByRole("button", { name: "Submit bank details" }));
    expect(screen.getByRole("button", { name: "Take Photo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Upload from Gallery" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
    expect(mocks.scan).toHaveBeenCalledOnce();
    expect(mocks.submit).toHaveBeenCalledOnce();
    finish({ ok: false, error: "unavailable" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Take Photo" })).not.toBeDisabled());
  });
});