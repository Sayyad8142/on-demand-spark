import { supabase } from "@/integrations/supabase/client";
import { assertOnline, boundedRead, LIVE_READ_TIMEOUT_MS } from "@/lib/requestTimeout";

export const AUTH_DRAFT_KEY = "didi-worker-auth-draft-v1";
export const LOGIN_ELIGIBILITY_TIMEOUT_MS = LIVE_READ_TIMEOUT_MS;

export type SignInEligibility = "eligible" | "not_registered" | "restricted";
export type VerifiedSignInEligibility = SignInEligibility | "recovery_required";
export type SignInIssue = Exclude<SignInEligibility, "eligible"> | "recovery_required" | "unavailable";

type RpcAnswer = {
  data: unknown;
  error: { code?: string; message?: string } | null;
};

function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 12 && cleaned.startsWith("91")) return `+${cleaned}`;
  if (cleaned.length === 10) return `+91${cleaned}`;
  return cleaned.startsWith("91") ? `+${cleaned}` : `+91${cleaned}`;
}

export function parseSignInEligibility(value: unknown): SignInEligibility {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid login eligibility response");
  const answer = value as { contract_version?: unknown; status?: unknown };
  if (answer.contract_version !== 1 || !["eligible", "not_registered", "restricted"].includes(String(answer.status))) {
    throw new Error("Invalid login eligibility response");
  }
  return answer.status as SignInEligibility;
}

export function parseVerifiedSignInEligibility(value: unknown): VerifiedSignInEligibility {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid verified login eligibility response");
  const answer = value as { contract_version?: unknown; status?: unknown };
  if (answer.contract_version !== 1 || !["eligible", "not_registered", "restricted", "recovery_required"].includes(String(answer.status))) {
    throw new Error("Invalid verified login eligibility response");
  }
  return answer.status as VerifiedSignInEligibility;
}

async function callLoginRpc(name: string, args?: Record<string, string>, parent?: AbortSignal): Promise<unknown> {
  assertOnline();
  const answer = await boundedRead(async signal => {
    // The additive functions are staged and intentionally absent from generated database types.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder = (supabase.rpc as any)(name, args);
    return await (typeof builder?.abortSignal === "function" ? builder.abortSignal(signal) : builder) as RpcAnswer;
  }, parent, LOGIN_ELIGIBILITY_TIMEOUT_MS);
  if (!answer || answer.error) {
    const code = answer?.error?.code;
    if (code === "PGRST202" || code === "PGRST301" || code === "42501") {
      // Configuration diagnostics contain only the provider code, never a phone or identity.
      console.error("[LoginEligibility] Backend RPC configuration unavailable", { code });
    }
    throw answer?.error ?? new Error("Login eligibility unavailable");
  }
  return answer.data;
}

/** Signed-out, minimal status only. No worker profile or identity is returned. */
export async function checkSignInEligibility(phone: string, signal?: AbortSignal): Promise<SignInEligibility> {
  return parseSignInEligibility(await callLoginRpc("check_worker_login_eligibility", { p_phone: normalizePhone(phone) }, signal));
}

/** Own verified session only; no phone, worker or user identifier is accepted from the client. */
export async function revalidateSignInEligibility(signal?: AbortSignal): Promise<VerifiedSignInEligibility> {
  return parseVerifiedSignInEligibility(await callLoginRpc("get_my_login_eligibility", undefined, signal));
}

/** Restore a rejected sign-in on the existing Auth screen without retaining an authenticated session. */
export function saveSignInIssue(issue: SignInIssue, phone: string): void {
  try {
    const phone10 = phone.replace(/\D/g, "").slice(-10);
    localStorage.setItem(AUTH_DRAFT_KEY, JSON.stringify({
      activeTab: issue === "not_registered" ? "signup" : "signin",
      signInPhone: phone10,
      signUpPhone: issue === "not_registered" ? phone10 : "",
      signInIssue: issue,
    }));
  } catch { /* storage can be unavailable; the Auth screen still shows the saved issue when possible */ }
}
