// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const dir = resolve(__dirname, '../../../docs/security-phase1-2026-12-16');
const MIGRATION = readFileSync(resolve(dir, '010_function_search_path_hardening.sql'), 'utf8');
const ROLLBACK = readFileSync(resolve(dir, '010_function_search_path_hardening_ROLLBACK.sql'), 'utf8');
let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  await db.exec('CREATE SCHEMA admin_private; CREATE SCHEMA extensions;');
  const functions = Array.from({ length: 56 }, (_, index) =>
    `CREATE FUNCTION fixture_${index + 1}() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;`
  ).join('\n');
  await db.exec(functions);
});

afterEach(async () => { await db.close(); });

describe('fixed function lookup paths', () => {
  it('hardens exactly 56 functions without changing their results and resets only that setting on rollback', async () => {
    await db.exec(MIGRATION);
    const hardened = await db.query<{ count: number }>(`
      SELECT count(*)::int AS count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname='public' AND l.lanname IN ('plpgsql','sql')
        AND p.proname NOT IN ('http_delete','http_get','http_head','http_header','http_patch','http_post','http_put')
        AND p.proconfig @> ARRAY['search_path=pg_catalog, public, admin_private, extensions, pg_temp']::text[]
    `);
    expect(hardened.rows[0].count).toBe(56);
    for (let index = 1; index <= 56; index++) {
      expect((await db.query<{ answer: number }>(`SELECT fixture_${index}() AS answer`)).rows[0].answer).toBe(1);
    }
    await db.exec(ROLLBACK);
    const remaining = await db.query<{ count: number }>(`
      SELECT count(*)::int AS count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname LIKE 'fixture_%'
        AND p.proconfig @> ARRAY['search_path=pg_catalog, public, admin_private, extensions, pg_temp']::text[]
    `);
    expect(remaining.rows[0].count).toBe(0);
  });
});
