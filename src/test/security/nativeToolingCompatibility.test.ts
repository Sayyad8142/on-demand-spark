// @vitest-environment node
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
it('declared archive tooling preserves Capacitor 7 template extraction without a range bypass', async () => {
  const root = await mkdtemp(join(tmpdir(), 'worker-tooling-'));
  try {
    const source = join(root, 'source'); const target = join(root, 'target');
    await mkdir(join(source, 'nested'), { recursive: true });
    await writeFile(join(source, 'nested', 'template.txt'), 'isolated worker template');
    const archive = join(root, 'template.tar.gz');
    const tar = require('tar');
    const declared = require('@capacitor/cli/package.json').dependencies.tar;
    expect(require('semver').satisfies(require('tar/package.json').version, declared)).toBe(true);
    await tar.create({ gzip: true, file: archive, cwd: source }, ['nested']);
    const cli = require.resolve('@capacitor/cli/package.json');
    const { extractTemplate } = require(join(cli, '..', 'dist', 'util', 'template.js'));
    await extractTemplate(archive, target);
    expect(await readFile(join(target, 'nested', 'template.txt'), 'utf8')).toBe('isolated worker template');
  } finally { await rm(root, { recursive: true, force: true }); }
});
it('declared glob matches isolated tooling files without altering them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'worker-glob-'));
  try {
    await writeFile(join(root, 'worker.txt'), 'isolated fixture');
    const { glob } = require('glob');
    expect(await glob('*.txt', { cwd: root })).toEqual(['worker.txt']);
    expect(await readFile(join(root, 'worker.txt'), 'utf8')).toBe('isolated fixture');
  } finally { await rm(root, { recursive: true, force: true }); }
});
it('declared minimatch versions retain legacy callable consumers and modern ESLint matching', () => {
  const legacy = require('minimatch'); expect(typeof legacy).toBe('function');
  expect(legacy('worker.txt', '*.txt')).toBe(true);
  const eslintRequire = createRequire(require.resolve('@typescript-eslint/typescript-estree'));
  const modern = eslintRequire('minimatch');
  expect(modern.minimatch('worker.txt', '*.txt')).toBe(true);
  expect(modern.minimatch('worker.txt', '*.png')).toBe(false);
});