import { it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validUpiSyntax } from '../smartPayout';
import { readSmartFixture,readSmartContractFixture } from '../smartPayoutFixtures';
it('candidate bootstrap returns before any production services',()=>{const s=readFileSync('src/main.tsx','utf8');const gate=s.indexOf("if (import.meta.env.MODE === 'smart-payout-candidate')");const end=s.indexOf('return;',gate);expect(gate).toBeGreaterThan(0);expect(end).toBeLessThan(s.indexOf('await initializeStorageCache()'));expect(end).toBeLessThan(s.indexOf('startNotificationLanguageSync'));});
it('Admin fixture timestamps are never changed on reread',async()=>{const first=await readSmartFixture('daily','clock-only',false,0);const later=await readSmartFixture('daily','clock-only',false,60000);expect(later.server_now).toBe(first.server_now);expect(later.valid_until).toBe(first.valid_until);});

it.each(['worker@upi','worker.name@bank','123456@okbank'])('UPI syntax accepts %s without provider verification', id => expect(validUpiSyntax(id)).toBe(true));
it.each(['','worker','worker@@upi',' worker@upi','worker@','worker@upi extra'])('UPI syntax refuses %s', id => expect(validUpiSyntax(id)).toBe(false));

it('returning to a fixture keeps original monotonic offset',async()=>{const first=await readSmartContractFixture('future-approved-scheduled-spec-only','clock-offset',false,0);const later=await readSmartContractFixture('future-approved-scheduled-spec-only','clock-offset',false,60000);expect(first.kind).toBe('preview');expect(later.kind).toBe('preview');if(later.kind==='preview')expect(later.fixtureElapsedMs).toBe(60000);expect(await readSmartContractFixture('future-approved-scheduled-spec-only','clock-offset',false,120000)).toEqual({kind:'fallback',reason:'expired'});});
