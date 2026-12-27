import type { PassbookFields } from "./passbookText";
import { fieldsNeedingReview } from "./passbookConfidence";
import { scanToForm } from "./passbookText";

export interface BankFormValues {
  holder: string; account: string; confirmation: string; ifsc: string; bankName: string; branch: string;
}
export type BankFormKey = keyof BankFormValues;
export type BankManualEdits = Partial<Record<BankFormKey, boolean>>;

/** Copy evidence, never verification. Edits (including cleared inputs) always win. */
export function mergeBankScan(current: BankFormValues, fields: PassbookFields, edited: BankManualEdits) {
  const scanned = scanToForm(fields);
  const values = { ...current };
  for (const key of ["holder", "account", "ifsc", "bankName", "branch"] as const) {
    if (!edited[key]) values[key] = scanned[key] || "";
  }
  if (!edited.account && !edited.confirmation) values.confirmation = scanned.confirmation;
  return { values, review: fieldsNeedingReview(fields).filter(key => !edited[key] && (key !== "branch" || !!fields.branch)) };
}