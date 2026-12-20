import { it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validUpiSyntax } from '../smartPayout';
import { readSmartFixture } from '../smartPayoutFixtures';
it('candidate bootstrap returns before any production services',()=>{const s=readFileSync('src/main.tsx','utf8');const gate=s.indexOf("if (import.meta.env.MODE === 'smart-payout-candidate')");const end=s.indexOf('return;',gate);expect(gate).toBeGreaterThan(0);expect(end).toBeLessThan(s.indexOf('await initializeStorageCache()'));expect(end).toBeLessThan(s.indexOf('startNotificationLanguageSync'));});
it('fixture server clock advances across reads and crosses cutoff',async()=>{const first=await readSmartFixture('daily','clock-only',false,0);const later=await readSmartFixture('daily','clock-only',false,60000);expect(Date.parse(later.server_now)-Date.parse(first.server_now)).toBe(60000);const cutoff=await readSmartFixture('daily','clock-only',false,36000000);expect(cutoff.payment_status).toBe('processing');expect(cutoff.next_processing_at).toBeNull();});

it.each(['worker@upi','worker.name@bank','123456@okbank'])('UPI syntax accepts %s without provider verification', id => expect(validUpiSyntax(id)).toBe(true));
it.each(['','worker','worker@@upi',' worker@upi','worker@','worker@upi extra'])('UPI syntax refuses %s', id => expect(validUpiSyntax(id)).toBe(false));
