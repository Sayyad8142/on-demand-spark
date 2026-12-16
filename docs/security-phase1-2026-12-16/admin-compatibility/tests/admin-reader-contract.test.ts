import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

describe('Admin full-access compatibility readers', () => {
  it('uses the Admin-protected flats base table, not the conflicting view package', () => {
    const source = readFileSync('src/lib/adminFlats.ts', 'utf8');
    expect(source).toContain('supabase.from("flats")');
    expect(source).not.toContain('admin_flats');
  });
  it('uses the Admin-protected app_config row for only the two operational flags', () => {
    const source = readFileSync('src/lib/operationalConfig.ts', 'utf8');
    expect(source).toContain('.from("app_config")');
    expect(source).not.toContain('admin_get_operational_config');
    expect(source).not.toContain('admin_set_operational_config');
    expect(source).not.toContain('get_operational_config');
    expect(source).not.toContain('price');
    expect(source).not.toContain('payout_amount');
  });
});
