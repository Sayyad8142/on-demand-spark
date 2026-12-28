import type { PassbookFields } from "./passbookText";

export interface IfscEntry { ifsc: string; bank: string; branch: string }
/** Public RBI-derived directory. Sends only a public branch code, no bank document or account. */
export async function lookupIfsc(ifsc: string, signal?: AbortSignal): Promise<IfscEntry | null> {
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return null;
  // No configured provider-independent directory is installed. Manual bank-name
  // entry remains available; do not introduce a Razorpay dependency or guess a bank.
  void signal;
  return null;
}

export function applyIfscDirectory(fields: PassbookFields, entry: IfscEntry | null): PassbookFields {
  if (!entry || fields.ifsc !== entry.ifsc) return fields;
  // Directory confirms a branch, NOT the account's existence or ownership.
  return { ...fields, bankName: entry.bank, branch: entry.branch,
    confidence: { ...fields.confidence, bankName: "directory", branch: "directory" } };
}