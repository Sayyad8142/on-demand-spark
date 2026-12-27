// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const dir='docs/booking-acceptance-p0-2026-12-27/';
const read=(f:string)=>readFileSync(dir+f,'utf8');
let db:PGlite;
const w1='11111111-1111-4111-8111-111111111111',w2='22222222-2222-4222-8222-222222222222';
const uid1='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',uid2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const b='33333333-3333-4333-8333-333333333333',r1='44444444-4444-4444-8444-444444444444',r2='55555555-5555-4555-8555-555555555555';
const call=async(uid=uid1,r=r1,gen=1)=>{
  await db.exec(`select set_config('test.uid','${uid}',false)`);
  return (await db.query<{r:any}>(`select try_accept_booking_v2('${b}','${r}',${gen}) r`)).rows[0].r;
};
const baseline=async()=>{await db.exec(read('baseline/accept_booking_authoritative.sql')+read('baseline/_validate_offer_action.sql')+read('baseline/try_accept_booking_v2.sql'));};
const patched=async()=>{
  // Exact staged definitions; production fingerprint gate tested separately.
  const staged=read('001_ADMIN_REVIEW_ONLY.sql');
  await db.exec(staged.slice(staged.indexOf('CREATE OR REPLACE FUNCTION public.accept_booking_authoritative'),staged.lastIndexOf('COMMIT;')));
};
beforeAll(async()=>{db=new PGlite();await db.exec(read('ISOLATED-SCHEMA.sql'));});
afterAll(async()=>{await db.close();});
beforeEach(async()=>{
  await db.exec(`truncate workers,bookings,booking_requests,booking_events,booking_status_history,ops_alerts;
    insert into workers(id,user_id,full_name) values('${w1}','${uid1}','Synthetic One'),('${w2}','${uid2}','Synthetic Two');
    insert into bookings(id) values('${b}');
    insert into booking_requests(id,booking_id,worker_id,timeout_at) values('${r1}','${b}','${w1}',now()+interval '60 seconds'),('${r2}','${b}','${w2}',now()+interval '60 seconds');`);
  await baseline();
});
describe('exact live core and staged idempotence in isolated PostgreSQL',()=>{
  it('BEFORE: a repeated same-worker request is refused after the first success',async()=>{
    expect(await call()).toMatchObject({success:true,accepted:true});
    expect(await call()).toMatchObject({success:false,error:'offer-closed'});
  });
  it('AFTER: the same exact accepted offer is acknowledged without additional assignment/events',async()=>{
    await patched(); expect(await call()).toMatchObject({success:true});
    expect(await call()).toMatchObject({success:true,already_accepted:true});
    expect((await db.query<{n:number}>(`select count(*)::int n from booking_events where type='accepted'`)).rows[0].n).toBe(1);
  });
  it('120 database acceptance attempts preserve instant/scheduled admission and explicit invalid-offer refusal',async()=>{
    await patched();
    for(let n=0;n<120;n++){
      await db.exec(`update bookings set worker_id=null,status='pending',booking_type='${n%2?'scheduled':'instant'}';update booking_requests set status='pending',timeout_at=now()+interval '60 seconds';update workers set is_busy=false,is_blocked=false;`);
      if(n%6===2)await db.exec(`update booking_requests set timeout_at=now()-interval '1 second' where id='${r1}'`);
      if(n%6===3)await db.exec(`update bookings set status='cancelled'`);
      if(n%6===4)await db.exec(`update workers set is_blocked=true where id='${w1}'`);
      const res=await call(uid1,r1,n%6===5?2:1);
      expect(res.success).toBe(n%6<2);
      if(n%6===2)expect(res.error).toBe('offer-expired');
      if(n%6===3)expect(res.error).toBe('Already assigned to someone else');
      if(n%6===4)expect(res.error).toBe('Your account is blocked');
      if(n%6===5)expect(res.error).toBe('stale-offer-generation');
    }
  });
  it('the second worker never gains a booking already won by the first',async()=>{
    await patched(); expect(await call()).toMatchObject({success:true}); expect((await call(uid2,r2)).success).toBe(false);
    expect((await db.query<{worker_id:string}>(`select worker_id from bookings`)).rows[0].worker_id).toBe(w1);
  });
  it.each(['is_blocked=true','is_available=false','is_active=false'])('existing eligibility %s is still enforced for a new assignment',async change=>{
    await patched();await db.exec(`update workers set ${change} where id='${w1}'`);expect((await call()).success).toBe(false);
  });
  it('exact request ownership and generation remain required for idempotent v2 acknowledgement',async()=>{
    await patched();await call();expect((await call(uid2,r1)).success).toBe(false);expect((await call(uid1,r1,2)).success).toBe(false);
  });
  it('legacy endpoint uses the same idempotent core; rollback restores the captured refusal',async()=>{
    await patched();await call();expect((await db.query<{r:any}>(`select accept_booking_authoritative('${b}',null) r`)).rows[0].r).toMatchObject({success:true,already_accepted:true});
    await db.exec(read('002_ROLLBACK_REVIEW_ONLY.sql'));expect(await call()).toMatchObject({success:false,error:'offer-closed'});
  });
  it('the staged package refuses changed live definitions instead of silently overwriting them',async()=>{
    await db.exec(`create or replace function try_accept_booking_v2(p_booking_id uuid,p_booking_request_id uuid,p_offer_generation integer) returns jsonb language sql as $$select '{}'::jsonb$$`);
    await expect(db.exec(read('001_ADMIN_REVIEW_ONLY.sql'))).rejects.toThrow('ACCEPTANCE_BASELINE_CHANGED');await db.exec('ROLLBACK');
  });
});
