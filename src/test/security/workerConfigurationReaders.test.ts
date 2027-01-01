// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
it.each(['src', 'android/app/src/main/java', 'supabase/functions'])('%s runtime does not read or subscribe directly to private flats/app_config tables', (directory) => {
  const root = resolve(directory); const unsafe: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = resolve(dir, entry.name);
      if (entry.isDirectory()) { if (!['test', '__tests__'].includes(entry.name)) walk(path); }
      else if (/\.(?:[jt]sx?|java|kt)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) && entry.name !== 'types.ts') {
        const text = readFileSync(path, 'utf8');
        if (/\.from\(\s*['"](?:flats|app_config)['"]\s*\)|table:\s*['"](?:flats|app_config)['"]|\/rest\/v1\/(?:flats|app_config)(?:\?|["'])/.test(text)) unsafe.push(path);
      }
    }
  };
  walk(root); expect(unsafe).toEqual([]);
});
