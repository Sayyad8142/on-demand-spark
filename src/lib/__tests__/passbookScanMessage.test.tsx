import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ scan: vi.fn() }));
vi.mock("@/lib/passbookScan", () => ({ hasNativePassbookScanner: () => true, scanPassbook: mocks.scan }));
import { BankDetailsForm } from "@/components/bank/BankDetailsForm";
import i18n from "@/i18n/config";
import { bankScanMessages } from "@/i18n/bankScanMessages";
const { fieldsFromReadings } = await vi.importActual<typeof import("@/lib/passbookScan")>("@/lib/passbookScan");
afterEach(cleanup);

describe("partial scan results", () => {
  it.each(["en", "hi", "te"] as const)("shows localized missing-field and retry messages in %s", async language => {
    await i18n.changeLanguage(language);
    mocks.scan.mockResolvedValue({ holder: "", account: "", ifsc: "", bankName: "State Bank of India" });
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    const gallery = String(i18n.t("worker.Upload_from_Gallery", { defaultValue: "Upload from Gallery" }));
    fireEvent.click(screen.getByRole("button", { name: gallery }));
    expect(await screen.findByText(bankScanMessages[language].Some_bank_details_could_not_be_detected_Please_complete_the_highlighted_fields)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: bankScanMessages[language].Retry_Scan })).toBeEnabled();
    await i18n.changeLanguage("en");
  });
  const scanWith = async (fields: object) => {
    mocks.scan.mockResolvedValue(fields);
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Take Photo" }));
  };
  it("fills three readable fields and reports partial extraction", async () => {
    await scanWith({ holder: "", account: "50100123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank" });
    expect(await screen.findByText("Some bank details could not be detected. Please complete the highlighted fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("IFSC code")).toHaveValue("HDFC0001234");
    expect(screen.getByLabelText("Bank account number")).toHaveValue("50100123456789");
    expect(screen.getByLabelText("Confirm account number")).toHaveValue("50100123456789");
  });
  it("fills a single readable field instead of rejecting the scan", async () => {
    await scanWith({ holder: "", account: "", ifsc: "HDFC0001234", bankName: "" });
    expect(await screen.findByText("Some bank details could not be detected. Please complete the highlighted fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("IFSC code")).toHaveValue("HDFC0001234");
  });
  it("does not call a branch-only scan complete", async () => {
    await scanWith({ holder: "", account: "", ifsc: "", bankName: "", branch: "TEST ROAD" });
    expect(await screen.findByText("Some bank details could not be detected. Please complete the highlighted fields.")).toBeInTheDocument();
    expect(screen.queryByText("Bank details scanned successfully. Please review your details.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Bank account number")).toHaveValue("");
  });
  it("fills all required fields before reporting complete extraction", async () => {
    await scanWith({ holder: "ASHA RAO", account: "00123456789", ifsc: "SBIN0004321", bankName: "State Bank of India", branch: "TEST ROAD", confidence: { account: "high" } });
    expect(await screen.findByText("Bank details scanned successfully. Please review your details.")).toBeInTheDocument();
    expect(screen.getByLabelText("Account holder name")).toHaveValue("ASHA RAO");
    expect(screen.getByLabelText("Bank name")).toHaveValue("State Bank of India");
    expect(screen.getByLabelText("Bank account number")).toHaveValue("00123456789");
    expect(screen.getByLabelText("IFSC code")).toHaveValue("SBIN0004321");
  });
  it("shows a scan failure only when nothing was read", async () => {
    await scanWith({ holder: "", account: "", ifsc: "", bankName: "" });
    expect(await screen.findByText("Unable to read your passbook. Please try a clearer photo or enter your bank details manually.")).toBeInTheDocument();
  });
  it("bank-name-only output highlights missing fields without a success message", async () => {
    await scanWith({ holder: "", account: "", ifsc: "", bankName: "State Bank of India" });
    expect(await screen.findByText("Some bank details could not be detected. Please complete the highlighted fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("Account holder name")).toHaveValue("");
    expect(screen.getByLabelText("Account holder name")).toHaveAccessibleDescription("Not detected. Please enter manually.");
    expect(screen.getByRole("button", { name: "Retry Scan" })).toBeEnabled();
  });
  it("retries processing failure without claiming extracted details", async () => {
    mocks.scan.mockRejectedValueOnce(new Error("scan_failed"));
    render(<BankDetailsForm onSubmitted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Upload from Gallery" }));
    expect(await screen.findByText("Something went wrong while scanning. Please try again.")).toBeInTheDocument();
    mocks.scan.mockResolvedValue({ holder: "", account: "", ifsc: "", bankName: "State Bank of India" });
    fireEvent.click(screen.getByRole("button", { name: "Retry Scan" }));
    expect(await screen.findByText("Some bank details could not be detected. Please complete the highlighted fields.")).toBeInTheDocument();
  });
});

describe("native phone readings", () => {
  it("combines the normal and high-contrast readings field by field", () => {
    expect(fieldsFromReadings(["IFSC: HDFC0001234\nHDFC BANK", "Account No: 50100123456789\nIFSC: HDFC0001234"]))
      .toEqual({ holder: "", account: "50100123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank" });
  });
});
