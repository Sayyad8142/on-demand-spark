export type WorkerPayoutMode = "banktransfer" | "upi";

export interface WorkerPayoutSelection {
  mode: WorkerPayoutMode;
  reason: string;
  hasBankAccount: boolean;
  hasIfsc: boolean;
  bankVerified: boolean;
  hasUpi: boolean;
  accountNumber: string | null;
  ifsc: string | null;
  upiId: string | null;
}

export function normalizeAccountNumber(value: string | null | undefined): string | null {
  const normalized = String(value || "").replace(/\s+/g, "").trim();
  return normalized || null;
}

export function normalizeIfsc(value: string | null | undefined): string | null {
  const normalized = String(value || "").trim().toUpperCase();
  return normalized || null;
}

export function normalizeUpiId(value: string | null | undefined): string | null {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized || null;
}

export function maskAccountNumber(value: string | null | undefined): string | null {
  const normalized = normalizeAccountNumber(value);
  if (!normalized) return null;
  if (normalized.length <= 4) return `****${normalized}`;
  return `${"*".repeat(Math.max(normalized.length - 4, 4))}${normalized.slice(-4)}`;
}

export function maskUpiId(value: string | null | undefined): string | null {
  const normalized = normalizeUpiId(value);
  if (!normalized) return null;
  const [handle, domain] = normalized.split("@");
  if (!domain) return `${normalized.slice(0, 3)}***`;
  return `${handle.slice(0, 3)}***@${domain}`;
}

export function getWorkerPayoutMode(worker: any):
  | { ok: true; selection: WorkerPayoutSelection }
  | { ok: false; error: string; selection: WorkerPayoutSelection } {
  const accountNumber = normalizeAccountNumber(worker?.bank_account_number);
  const ifsc = normalizeIfsc(worker?.ifsc_code);
  const upiId = normalizeUpiId(worker?.upi_id);

  const selection: WorkerPayoutSelection = {
    mode: "upi",
    reason: "upi_available_only",
    hasBankAccount: Boolean(accountNumber && /^[0-9]{9,18}$/.test(accountNumber)),
    hasIfsc: Boolean(ifsc && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)),
    bankVerified: worker?.bank_details_verified === true,
    hasUpi: Boolean(upiId),
    accountNumber,
    ifsc,
    upiId,
  };

  if (selection.hasBankAccount && selection.hasIfsc) {
    selection.mode = "banktransfer";
    selection.reason = selection.bankVerified
      ? "verified_bank_details_available"
      : "bank_details_available_without_verified_flag";
    return { ok: true, selection };
  }

  if (selection.hasUpi) {
    return { ok: true, selection };
  }

  return {
    ok: false,
    error:
      "Worker payout details incomplete: valid bank account + IFSC or a valid UPI ID is required",
    selection,
  };
}

export function buildBeneficiaryInstrumentDetails(selection: WorkerPayoutSelection) {
  return selection.mode === "banktransfer"
    ? {
        bank_account_number: selection.accountNumber,
        bank_ifsc: selection.ifsc,
      }
    : {
        vpa: selection.upiId,
      };
}

export function getInstrumentTypeFromBeneficiaryResponse(response: any): WorkerPayoutMode | null {
  const instrument =
    response?.data?.beneficiary_instrument_details ||
    response?.beneficiary_instrument_details ||
    response?.data?.beneficiary_details?.beneficiary_instrument_details ||
    response?.beneficiary_details?.beneficiary_instrument_details ||
    null;

  if (!instrument || typeof instrument !== "object") return null;
  if (instrument.bank_account_number || instrument.bank_ifsc) return "banktransfer";
  if (instrument.vpa) return "upi";
  return null;
}

export function providerBankMatches(response: any, account: string, ifsc: string): boolean {
  const instrument = response?.data?.beneficiary_instrument_details || response?.beneficiary_instrument_details
    || response?.data?.beneficiary_details?.beneficiary_instrument_details;
  return normalizeAccountNumber(instrument?.bank_account_number) === normalizeAccountNumber(account)
    && normalizeIfsc(instrument?.bank_ifsc) === normalizeIfsc(ifsc);
}

export function maskInstrumentForLogs(selection: WorkerPayoutSelection) {
  return selection.mode === "banktransfer"
    ? {
        bank_account_number: maskAccountNumber(selection.accountNumber),
        bank_ifsc: selection.ifsc,
      }
    : {
        vpa: maskUpiId(selection.upiId),
      };
}