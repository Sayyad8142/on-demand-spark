/** Pure local bank validation; no session, storage or provider imports. */
export interface BankInput {
  holder: string; account: string; confirmation: string; ifsc: string; bankName?: string;
}

export type BankField = "holder" | "account" | "confirmation" | "ifsc" | "bankName";

/** Maps the existing validation message to its input for inline presentation only. */
export function bankErrorField(error: string | null): BankField | null {
  if (error === "Account holder name is required") return "holder";
  if (error === "Account number must be 9–18 digits") return "account";
  if (error === "Account numbers do not match") return "confirmation";
  if (error === "Please enter a valid IFSC code." || error === "Invalid IFSC code (e.g., HDFC0001234)") return "ifsc";
  if (error === "Bank name is required") return "bankName";
  return null;
}

/** True when the worker left every bank field blank (signup "Skip for now"). */
export function isBankInputEmpty(bank: BankInput | null | undefined): boolean {
  if (!bank) return true;
  return [bank.holder, bank.account, bank.confirmation, bank.ifsc, bank.bankName ?? ""].every(v => !v.trim());
}

/** Signup: bank is optional; all-empty is allowed, otherwise all five fields must be valid. */
export function validateOptionalSignupBank(bank: BankInput): string | null {
  return isBankInputEmpty(bank) ? null : validateBankInput(bank);
}

export function validateBankInput(bank: BankInput): string | null {
  if (bank.holder.trim().length < 2) return "Account holder name is required";
  if (!/^\d{9,18}$/.test(bank.account.trim())) return "Account number must be 9–18 digits";
  if (bank.account.trim() !== bank.confirmation.trim()) return "Account numbers do not match";
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bank.ifsc.trim().toUpperCase())) return "Invalid IFSC code (e.g., HDFC0001234)";
  if (bank.bankName !== undefined && bank.bankName.trim().length < 2) return "Bank name is required";
  return null;
}


/** New registrations cannot omit bank details; existing worker work access is independent. */
export function validateRequiredSignupBank(bank: BankInput | null | undefined): string | null {
  if (!bank) return "Please enter your bank details again.";
  return validateBankInput({ ...bank, bankName: bank.bankName ?? "" });
}
