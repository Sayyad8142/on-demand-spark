/** Inject the official Standard Webhooks library in Deno (npm:standardwebhooks@1.0.0). */
export interface VerifierConstructor {
  new(secret: string): { verify(body: string, headers: Record<string, string>): unknown };
}
export function officialSignatureVerifier(Webhook: VerifierConstructor, secret: string) {
  // Supabase displays v1,whsec_<base64>. Library itself accepts whsec_<base64>.
  const normalized = secret.startsWith('v1,') ? secret.slice(3) : secret;
  if (!normalized.startsWith('whsec_')) throw new Error('Supabase hook signing secret required');
  const verifier = new Webhook(normalized);
  return (body: string, headers: Record<string, string>) => verifier.verify(body, headers);
}
