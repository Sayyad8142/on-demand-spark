import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ scan: vi.fn() }));
vi.mock("@/lib/passbookScan", () => ({ hasNativePassbookScanner: () => true, scanPassbook: mocks.scan }));
import { BankDetailsForm } from "@/components/bank/BankDetailsForm";
const { fieldsFromReadings } = await vi.importActual<typeof import("@/lib/passbookScan")>("@/lib/passbookScan");
afterEach(cleanup);

describe("partial scan results", () => {
  const scanWith = async (fields: object) => {
    mocks.scan.mockResolvedValue(fields);
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
  };
  it("fills three readable fields and reports partial extraction", async () => {
    await scanWith({ holder: "", account: "50100123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank" });
    expect(await screen.findByText("Some bank details could not be read. Please complete the missing fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("IFSC code")).toHaveValue("HDFC0001234");
    expect(screen.getByLabelText("Bank account number")).toHaveValue("50100123456789");
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("50100123456789");
  });
  it("fills a single readable field instead of rejecting the scan", async () => {
    await scanWith({ holder: "", account: "", ifsc: "HDFC0001234", bankName: "" });
    expect(await screen.findByText("Some bank details could not be read. Please complete the missing fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("IFSC code")).toHaveValue("HDFC0001234");
  });
  it("does not call a branch-only scan complete", async () => {
    await scanWith({ holder: "", account: "", ifsc: "", bankName: "", branch: "TEST ROAD" });
    expect(await screen.findByText("Some bank details could not be read. Please complete the missing fields.")).toBeInTheDocument();
    expect(screen.queryByText("Bank details detected. Please review and confirm.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Bank account number")).toHaveValue("");
  });
  it("fills all required fields before reporting complete extraction", async () => {
    await scanWith({ holder: "ASHA RAO", account: "00123456789", ifsc: "SBIN0004321", bankName: "State Bank of India" });
    expect(await screen.findByText("Bank details detected. Please review and confirm.")).toBeInTheDocument();
    expect(screen.getByLabelText("Account holder name")).toHaveValue("ASHA RAO");
    expect(screen.getByLabelText("Bank name")).toHaveValue("State Bank of India");
    expect(screen.getByLabelText("Bank account number")).toHaveValue("00123456789");
    expect(screen.getByLabelText("IFSC code")).toHaveValue("SBIN0004321");
  });
  it("shows a scan failure only when nothing was read", async () => {
    await scanWith({ holder: "", account: "", ifsc: "", bankName: "" });
    expect(await screen.findByText("Unable to read bank details. Please retake the photo or enter your details manually.")).toBeInTheDocument();
  });
});

describe("native phone readings", () => {
  it("combines the normal and high-contrast readings field by field", () => {
    expect(fieldsFromReadings(["IFSC: HDFC0001234\nHDFC BANK", "Account No: 50100123456789\nIFSC: HDFC0001234"]))
      .toEqual({ holder: "", account: "50100123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank" });
  });
});
