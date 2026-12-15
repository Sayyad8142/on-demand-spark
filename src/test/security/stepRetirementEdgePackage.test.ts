// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../../docs/step-counter-removal-2026-12-15/edge-deploy');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const sha256 = (source: string) => createHash('sha256').update(source).digest('hex');

describe('reviewed Admin Edge replacement package', () => {
  it('pins the transactional completion source and keeps payouts read-only', () => {
    const source = read('complete-booking-with-otp/index.ts');
    expect(sha256(source)).toBe('b3032c884c4e9fe1dfd3b0a3e567db9a79f0e4bd83419d1fec067862ae199601');
    expect(source).toContain('rpc("_closing_otp_verify_and_complete"');
    expect(source).toContain('START_NOT_VERIFIED');
    expect(source).not.toContain('createOrFetchPayout');
    expect(source).not.toMatch(/from\(["']worker_payouts["']\)[\s\S]{0,100}\.insert\(/);
  });

  it('pins owner-authenticated heartbeat validation and its ownership helper', () => {
    const source = read('worker-heartbeat/index.ts');
    const auth = read('_shared/worker-owner-auth.ts');
    expect(sha256(source)).toBe('eef9467c2ae51a31cf67d1a32978d9dc889bae67f3df084570855b02e3ac8a0b');
    expect(source).toContain('HeartbeatSchema.safeParse');
    expect(source).toContain('authorizeWorkerOwner');
    expect(auth).toContain('.eq("user_id", data.user.id)');
    expect(auth).toContain('.eq("id", workerId)');
  });

  it('pins the observe-only watchdog, never the legacy five-minute pauser', () => {
    const source = read('worker-health-watchdog/index.ts');
    expect(sha256(source)).toBe('76533428a9b567dd274e48a893c92a90a833a9088d37c8e055e559c4797250a1');
    expect(source).toContain('const dryRun = true');
    expect(source).toContain('Heartbeat timeout auto-offline is DEPRECATED.');
    expect(source).not.toContain('const HEARTBEAT_STALE_MIN = 5');
  });
});
