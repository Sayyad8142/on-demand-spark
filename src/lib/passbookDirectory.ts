import type { PassbookFields } from "./passbookText";

export interface IfscEntry { ifsc: string; bank: string; branch: string }
/** Public RBI-derived directory. Sends only a public branch code, no bank document or account. */
export async function lookupIfsc(ifsc: string, signal?: AbortSignal): Promise<IfscEntry | null> {
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return null;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 2000);
  try {
    if (signal?.aborted) return null;
    const response = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(ifsc)}`, {
      signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer",
    });
    if (!response.ok) return null;
    const value = await response.json();
    if (value.IFSC !== ifsc || typeof value.BANK !== "string" || typeof value.BRANCH !== "string"
      || !value.BANK.trim() || !value.BRANCH.trim() || value.BANK.length > 60 || value.BRANCH.length > 100) return null;
    return { ifsc, bank: value.BANK.trim(), branch: value.BRANCH.trim() };
  } catch { return null; }
  finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); }
}

export function applyIfscDirectory(fields: PassbookFields, entry: IfscEntry | null): PassbookFields {
  if (!entry || fields.ifsc !== entry.ifsc) return fields;
  // Directory confirms a branch, NOT the account's existence or ownership.
  return { ...fields, bankName: entry.bank, branch: entry.branch,
    confidence: { ...fields.confidence, bankName: "directory", branch: "directory" } };
}