import {describe,it,expect} from 'vitest';
import {readSmartFixture,adminFixtures} from '../smartPayoutFixtures';
import {processingRemaining,progressSegments,SMART_PAYOUT_CANDIDATE} from '../smartPayout';
import {smartDate,smartText} from '@/i18n/smartPayoutMessages';
describe('Admin contract display only',()=>{
 it('is OFF in normal builds',()=>expect(SMART_PAYOUT_CANDIDATE).toBe(false));
 it.each(Object.keys(adminFixtures))('renders unchanged Admin %s',async name=>expect((await readSmartFixture(name,'test',false,0)).account_key).toBe(adminFixtures['completed-3'].account_key));
 it.each([0,1,2,3,4,9,10,11,100])('progress is certified booking count %i',async n=>expect(progressSegments(await readSmartFixture(`completed-${n}`,'progress',false,0)).filter(s=>s.filled)).toHaveLength(Math.min(n,10)));
 it('null count is not filled',async()=>expect(progressSegments(await readSmartFixture('uncertified-history','p',false,0)).every(s=>!s.filled)).toBe(true));
 it('only Admin-labelled active specification shows countdown',async()=>{const s=await readSmartFixture('future-approved-scheduled-spec-only','timer',false,0);expect(processingRemaining(s,0)).toEqual({kind:'countdown',ms:23400000});expect(processingRemaining(s,120000)).toEqual({kind:'refresh'});});
 it.each(['pending','processing','held','returned','payment-unknown','payment-pending_approval'])('no inferred countdown for %s',async x=>expect(processingRemaining(await readSmartFixture(x,'time',false,0),0).kind).toBe('status'));
 it('IST formatting is independent of device zone',()=>expect(smartDate('2026-12-26T14:30:00Z','en')).toContain('8:00 pm'));
 it.each(['en','hi','te'] as const)('dynamic en/hi/te counts in %s',l=>expect(smartText('weeklyLeft',l,{n:7})).toContain('7'));
});
