import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const files = [
  'src/hooks/useFlats.ts',
  'src/hooks/useFlatSize.ts',
  'src/hooks/useAppConfigFlags.ts',
  'src/hooks/useBookingPauseFlags.ts',
];

describe('restricted-table reader contract', () => {
  for (const file of files) {
    it(`${file} contains no direct flats or app_config table read`, () => {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toContain(".from('flats')");
      expect(source).not.toContain('.from("flats")');
      expect(source).not.toContain(".from('app_config')");
      expect(source).not.toContain('.from("app_config")');
      expect(source).not.toContain('/rest/v1/app_config?');
    });
  }
  it('own-size endpoint source accepts no customer or flat identifier from the request', () => {
    const source = readFileSync('supabase/functions/get-my-flat-size/index.ts', 'utf8');
    expect(source).toContain('.eq("firebase_uid", firebaseUid)');
    expect(source).not.toContain('req.json');
    expect(source).not.toContain('request.json');
  });
});
