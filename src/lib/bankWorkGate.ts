/**
 * Fresh-cohort bank work gate. The database refuses switching availability ON
 * (P0001, message starting "BANK_VERIFICATION_REQUIRED:") until the worker's
 * current bank account is genuinely verified. This module only recognises that
 * answer; the server stays the sole authority and nothing here grants access.
 */
export const BANK_VERIFICATION_REQUIRED_CODE = "BANK_VERIFICATION_REQUIRED";
export const BANK_VERIFICATION_REQUIRED_TITLE = "Bank verification required";
export const BANK_VERIFICATION_REQUIRED_MESSAGE = "Your bank account must be verified before you can go online.";

const mentions = (value: unknown): boolean => typeof value === "string" && value.includes(BANK_VERIFICATION_REQUIRED_CODE);

/** True only when the server's own answer names the bank gate; any read problem is "not recognised". */
export async function isBankVerificationRequired(error: unknown, data?: unknown): Promise<boolean> {
  const body = data as { error?: unknown; detail?: unknown } | null | undefined;
  if (mentions(body?.error) || mentions(body?.detail)) return true;
  const e = error as { message?: unknown; context?: unknown } | null | undefined;
  if (mentions(e?.message)) return true;
  const context = e?.context as { clone?: () => { text: () => Promise<string> } } | null | undefined;
  if (typeof context?.clone !== "function") return false;
  try { return mentions(await context.clone().text()); } catch { return false; }
}
