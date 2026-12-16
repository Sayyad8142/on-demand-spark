import { z } from 'npm:zod@3.25.76';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import type { WorkerAuthorization } from '../_shared/workerAuth.ts';

const schema = z.object({
  reason: z.string().min(1).max(200),
  booking_id: z.string().uuid().nullish(),
  booking_request_id: z.string().uuid().nullish(),
  app_state: z.string().max(40).nullish(),
  notification_permission: z.string().max(40).nullish(),
  overlay_granted: z.boolean().nullish(), battery_optimized: z.boolean().nullish(),
  fcm_token_status: z.string().max(40).nullish(), fcm_token_present: z.boolean().nullish(),
  is_online_toggle: z.boolean().nullish(), network_online: z.boolean().nullish(),
  last_heartbeat_at: z.string().datetime({ offset: true }).nullish(),
  last_notification_at: z.string().datetime({ offset: true }).nullish(),
  app_version: z.string().max(100).nullish(), platform: z.string().max(40).nullish(),
  manufacturer: z.string().max(100).nullish(), model: z.string().max(100).nullish(),
  sdk: z.number().int().min(1).max(200).nullish(),
  extra: z.record(z.unknown()).refine(value => JSON.stringify(value).length <= 8192, 'metadata_too_large').optional(),
});
export type DiagnosticBody = z.infer<typeof schema>;
export interface DiagnosticDependencies {
  authorize: (request: Request) => Promise<WorkerAuthorization>;
  resolveOffer: (identity: Extract<WorkerAuthorization, { ok: true }>, body: DiagnosticBody) => Promise<{ bookingId: string; requestId: string } | null>;
  save: (identity: Extract<WorkerAuthorization, { ok: true }>, body: DiagnosticBody) => Promise<{ id?: string; deduped?: boolean }>;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
function cleanMetadata(value: unknown, depth = 0): unknown {
  if (depth > 4) return null;
  if (typeof value === 'string') return value.slice(0, 500);
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (Array.isArray(value)) return value.slice(0, 30).map(item => cleanMetadata(item, depth + 1));
  if (typeof value === 'object' && value) return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/token|secret|password|jwt|authorization|session/i.test(key))
    .slice(0, 30).map(([key, item]) => [key, cleanMetadata(item, depth + 1)]));
  return null;
}
/** Diagnostic evidence only: never changes an offer, booking, wallet or worker state. */
export function createDiagnosticHandler(deps: DiagnosticDependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    try {
      const identity = await deps.authorize(request);
      if (!identity.ok) return json({ error: identity.error }, identity.status);
      const parsed = schema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return json({ error: 'invalid_request', fields: parsed.error.flatten().fieldErrors }, 400);
      const body = parsed.data;
      if (body.extra && Object.keys(body.extra).length > 30) return json({ error: 'invalid_metadata' }, 400);
      if (body.booking_id || body.booking_request_id) {
        const offer = await deps.resolveOffer(identity, body);
        if (!offer) return json({ error: 'offer_not_found' }, 403);
        body.booking_id = offer.bookingId;
        body.booking_request_id = offer.requestId;
      }
      // Remove credential-shaped metadata, even when a caller tries to submit it.
      body.extra = cleanMetadata(body.extra ?? {}) as Record<string, unknown>;
      return json({ ok: true, ...await deps.save(identity, body) });
    } catch { return json({ error: 'diagnostic_unavailable' }, 500); }
  };
}