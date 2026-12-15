import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { syncCashfreeBeneficiary } from "./cashfree-beneficiary.ts";

// Request order under test (register_target, bank transfer):
//   1. GET  ?beneficiary_id=<deterministic id>          — is our own target already there?
//   2. GET  ?bank_account_number=…&bank_ifsc=…          — duplicate-prevention lookup before creating
//   3. POST /payout/beneficiary                         — only when 2 found nothing
//   4. GET  ?beneficiary_id=<deterministic id>          — only after a 409, to confirm a concurrent create
const ACCOUNT = "123456789";
const IFSC = "ABCD0123456";
type Call = { method: string; kind: "by_id" | "by_bank" | "create"; id: string | null; account: string | null; ifsc: string | null; body: any };

async function harness(respond: (call: Call, seen: Call[]) => Response) {
  const pair = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-1" }, true, ["encrypt", "decrypt"]);
  const bytes = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const publicKeyPem = `-----BEGIN PUBLIC KEY-----\n${btoa(String.fromCharCode(...bytes))}\n-----END PUBLIC KEY-----`;
  const updates: Record<string, unknown>[] = [];
  const tables: string[] = [];
  const client = { from(table: string) {
    tables.push(table);
    const query = {
      select() { return query; }, eq() { return query; }, neq() { return query; }, is() { return query; }, limit() { return query; }, in() { return query; },
      update(value: Record<string, unknown>) { updates.push(value); return query; }, upsert() { return query; }, insert() { return query; },
      maybeSingle() { return Promise.resolve({ data: null, error: null }); },
      then(resolve: (v: {data: unknown[]; count: number; error: null}) => unknown) { return Promise.resolve({ data: [], count: 0, error: null }).then(resolve); },
    };
    return query;
  } };
  const worker = { id: "00000000-0000-0000-0000-000000000001", account_holder_name: "Test Holder", bank_account_number: ACCOUNT, ifsc_code: IFSC, bank_name: "Test Bank", cashfree_beneficiary_id: null };
  const calls: Call[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    assertEquals(url.origin + url.pathname, "https://provider.invalid/payout/beneficiary");
    const method = init?.method ?? "GET";
    const call: Call = {
      method,
      kind: method === "POST" ? "create" : url.searchParams.has("beneficiary_id") ? "by_id" : "by_bank",
      id: url.searchParams.get("beneficiary_id"),
      account: url.searchParams.get("bank_account_number"),
      ifsc: url.searchParams.get("bank_ifsc"),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    };
    calls.push(call);
    return respond(call, calls);
  };
  try {
    const result = await syncCashfreeBeneficiary({ supabase: client, worker, creds: { baseUrl: "https://provider.invalid", apiVersion: "2024-01-01", clientId: "test", clientSecret: "synthetic", publicKeyPem } });
    return { result, calls, updates, tables };
  } finally { globalThis.fetch = originalFetch; }
}

const notFound = () => new Response("{}", { status: 404 });
const matchingInstrument = { bank_account_number: ACCOUNT, bank_ifsc: IFSC };
const noPayoutWrites = (tables: string[]) => assertEquals(tables.some(t => t === "worker_payout_attempts" || t === "worker_payouts"), false);

Deno.test("concurrent duplicate beneficiary creation reuses the matching target without review or payout", async () => {
  const { result, calls, updates, tables } = await harness((call, seen) => {
    if (call.kind === "create") return new Response(JSON.stringify({ message: "already exists" }), { status: 409 });
    if (call.kind === "by_bank") return notFound(); // explicit "no beneficiary for this account + IFSC"
    const earlierIdReads = seen.filter(c => c.kind === "by_id").length;
    return earlierIdReads === 1 ? notFound() : new Response(JSON.stringify({ beneficiary_instrument_details: matchingInstrument }), { status: 200 });
  });
  assertEquals(calls.map(c => `${c.method} ${c.kind}`), ["GET by_id", "GET by_bank", "POST create", "GET by_id"]);
  const [firstId, bankLookup, create, confirm] = calls;
  assert(firstId.id, "first lookup must use the deterministic beneficiary id");
  assertEquals(firstId.account, null);
  assertEquals([bankLookup.account, bankLookup.ifsc, bankLookup.id], [ACCOUNT, IFSC, null]);
  assertEquals(create.body.beneficiary_id, firstId.id);
  assertEquals(confirm.id, firstId.id);
  assertEquals(result.outcome, "reused");
  assertEquals(result.beneficiary_id, firstId.id);
  assertEquals(updates.some(u => u.cashfree_beneficiary_status === "review_required"), false);
  assertEquals(updates.some(u => "bank_details_verified" in u), false);
  noPayoutWrites(tables);
});

Deno.test("an existing verified beneficiary for the same account and IFSC is reused without creating a duplicate", async () => {
  const { result, calls, updates, tables } = await harness((call) => {
    if (call.kind === "by_id") return notFound();
    if (call.kind === "by_bank") return new Response(JSON.stringify({
      beneficiary_id: "existing_bene_1", beneficiary_name: "Test Holder", beneficiary_status: "VERIFIED",
      beneficiary_instrument_details: matchingInstrument,
    }), { status: 200 });
    throw new Error("POST must not be sent when a matching verified beneficiary exists");
  });
  assertEquals(calls.map(c => `${c.method} ${c.kind}`), ["GET by_id", "GET by_bank"]);
  assertEquals([calls[1].account, calls[1].ifsc], [ACCOUNT, IFSC]);
  assertEquals(result.outcome, "reused");
  assertEquals(result.beneficiary_id, "existing_bene_1");
  assertEquals(updates.some(u => u.cashfree_beneficiary_id === "existing_bene_1" && u.cashfree_beneficiary_status === "synced"), true);
  assertEquals(updates.some(u => u.cashfree_beneficiary_status === "review_required"), false);
  assertEquals(updates.some(u => "bank_details_verified" in u), false);
  noPayoutWrites(tables);
});

Deno.test("an existing beneficiary whose registered name differs goes to Admin review and is never duplicated", async () => {
  const { result, calls, updates, tables } = await harness((call) => {
    if (call.kind === "by_id") return notFound();
    if (call.kind === "by_bank") return new Response(JSON.stringify({
      beneficiary_id: "existing_bene_2", beneficiary_name: "Someone Else", beneficiary_status: "VERIFIED",
      beneficiary_instrument_details: matchingInstrument,
    }), { status: 200 });
    throw new Error("POST must not be sent when the account already exists at the provider");
  });
  assertEquals(calls.map(c => `${c.method} ${c.kind}`), ["GET by_id", "GET by_bank"]);
  assertEquals(result.outcome, "review_required");
  assertEquals(updates.some(u => u.cashfree_beneficiary_status === "review_required"), true);
  assertEquals(updates.some(u => u.cashfree_beneficiary_id === "existing_bene_2"), false);
  assertEquals(updates.some(u => "bank_details_verified" in u), false);
  noPayoutWrites(tables);
});
