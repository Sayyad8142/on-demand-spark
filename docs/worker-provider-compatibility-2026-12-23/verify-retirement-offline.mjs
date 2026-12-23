import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Run from the unpacked minimal security package; never sends an HTTP request.
const root = process.argv[2] || process.cwd();
const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type' };
const forbidden = () => { throw new Error('Forbidden document, credentials, network or logging operation'); };
const logger = new Proxy({}, { get: () => forbidden });
let cases = 0;
for (const name of ['extract-bank-details', 'create-worker-payout-account']) {
  const source = readFileSync(resolve(root, 'supabase/functions', name, 'index.ts'), 'utf8');
  assert.match(source, /^import \{ corsHeaders \} from "npm:@supabase\/supabase-js@2\/cors";/);
  let handler;
  const deno = new Proxy({ serve: fn => { handler = fn; } }, { get(target, key) { return key === 'serve' ? target.serve : forbidden(); } });
  new Function('Deno', 'corsHeaders', 'fetch', 'console', source.replace(/^import .*;\n/m, ''))(deno, corsHeaders, forbidden, logger);
  assert.equal(typeof handler, 'function');
  for (const method of ['OPTIONS', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'UNKNOWN']) {
    const request = new Proxy({ method }, { get(target, key) { return key === 'method' ? target.method : forbidden(); } });
    const response = await handler(request);
    assert.equal(response.status, method === 'OPTIONS' ? 200 : 410);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    if (method === 'OPTIONS') assert.equal(await response.text(), 'ok');
    else {
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(response.headers.get('Content-Type'), 'application/json');
      assert.deepEqual(await response.json(), { success: false, error: 'legacy_workflow_retired' });
    }
    cases++;
  }
}
console.log(JSON.stringify({ scope: 'offline fake requests only; no hosted deployment', endpoints: 2, passed: cases, failed: 0 }));