/** Display-only classification. Never changes eligibility, holds, bank permissions or retries. */
export function payoutHoldDisplay(raw: string | null | undefined): { text: string | null; bankCorrection: boolean } {
  if (!raw?.trim()) return { text: null, bankCorrection: false };
  const r = raw.trim();
  if (/BENE_NOT_REGISTERED|BENEFICIARY_NOT_REGISTERED|beneficiary_not_ready|registration.*pending|being registered/i.test(r)) return { text: "Bank registration with Cashfree is pending.", bankCorrection: false };
  if (/INSUFFICIENT_BALANCE|provider_disabled|BANK_GATEWAY_ERROR|NPCI_UNAVAILABLE|BANK_OFFLINE|CONNECTION_TIMEOUT|BAD_GATEWAY/i.test(r)) return { text: "Your payout is pending. We will process it once the payment service is available.", bankCorrection: false };
  const correction = r.startsWith("Correction Required:") ? r.slice("Correction Required:".length).trim() : null;
  if (/INVALID_ACCOUNT|INVALID_IFSC|ACCOUNT_BLOCKED|BANK_ACCOUNT_INVALID|BANK_IFSC_INVALID|BENE_NAME_DIFFERS|Correct your bank details/i.test(r) || (correction && !/^[A-Z][A-Z0-9_]+$/.test(correction) && correction !== "transfer failed")) return { text: "Please correct your bank details to receive your earnings.", bankCorrection: true };
  if (/^Add (a |your )?bank account|^Earnings are held until you add/i.test(r)) return { text: "Add a bank account to receive earnings.", bankCorrection: false };
  // Never show provider failure codes, internal IMPS hold labels or free-form bank notes as the primary message.
  return { text: "Didi Now is checking this payout.", bankCorrection: false };
}