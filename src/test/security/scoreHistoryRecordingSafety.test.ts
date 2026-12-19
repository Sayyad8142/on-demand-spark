import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, expect } from 'vitest';
import type { ScoreHistory } from '@/lib/performanceScoreHistory';
let db:PGlite;
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const baseline=readFileSync('docs/score-history-backend-2026-12-19/BASELINE.sql','utf8');
const migration=readFileSync('docs/score-history-backend-2026-12-19/001_history.sql','utf8');
async function history(w=A,limit=20,direction='all',days:number|null=null,before:string|null=null) {
 await db.query("select set_config('test.uid',$1,false)",[w]);return (await db.query<{r:ScoreHistory}>('select get_my_performance_score_history($1,$2::bigint,$3,$4) r',[limit,before,direction,days])).rows[0].r;
}
async function recalc(w=A){await db.query('select recalc_worker_priority_score_one($1)',[w]);}
beforeAll(async()=>{
 db=new PGlite();await db.exec(`create role authenticated; create role anon;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table workers(id uuid primary key,user_id text,deleted_at timestamptz,priority_score numeric,score_reason text,rating numeric default 0,admin_override_rating numeric,last_7_days_online_hours numeric default 0,last_seen_at timestamptz,last_active_at timestamptz,last_heartbeat_at timestamptz,last_device_ack_at timestamptz,last_popup_ack_at timestamptz,last_acknowledged_booking_at timestamptz,no_ack_count integer default 0,push_deprioritized_until timestamptz,last_7_days_completed_bookings integer,not_reached_7d integer,admin_fault_7d integer,acceptance_rate_7d numeric,total_requests_7d integer,rating_bucket text,priority_score_updated_at timestamptz);
 create table bookings(id uuid primary key,worker_id uuid,status text,completed_at timestamptz);
 create table worker_reach_events(id uuid default gen_random_uuid(),booking_id uuid,worker_id uuid,reach_outcome text,created_at timestamptz,source text,note text);
 create table worker_fault_events(id uuid default gen_random_uuid(),booking_id uuid,worker_id uuid,created_at timestamptz);
 create table booking_requests(worker_id uuid,status text,created_at timestamptz);
 create table ops_settings(key text,value text);create table psv2_state(score_mode text,dispatch_mode text);insert into psv2_state values('current','equal');
 create function is_step_generated_reach_event(text,text) returns boolean language sql as $$select $1='step'$$;
 create function _late_start_active_points(uuid) returns numeric language sql as $$select 0::numeric$$;
 insert into workers(id,user_id,priority_score) values('${A}','${A}',0),('${B}','${B}',0);`);
 await db.exec(baseline);
 // The catalog format in offline PostgreSQL is compared with its exact local baseline.
 const hash=(await db.query<{h:string}>("select md5(pg_get_functiondef('recalc_worker_priority_score_one(uuid)'::regprocedure)) h")).rows[0].h;
 await db.exec(migration.replace(/<> '[a-f0-9]{32}'/,`<> '${hash}'`));
},30_000);
afterAll(async()=>await db.close());
describe('server performance history, unchanged production policy',()=>{
 it('preserves every original calculator statement after removing only observation and cleanup',()=>{
  let instrumented=migration.slice(migration.indexOf('CREATE OR REPLACE FUNCTION public.recalc_worker_priority_score_one'),migration.indexOf('CREATE TABLE public.worker_score_history_contract'));
  const start=instrumented.indexOf("  BEGIN\n  PERFORM set_config('app.score_history_context',jsonb_build_object(");
  const end=instrumented.indexOf('\n\n  UPDATE workers',start);
  instrumented=instrumented.slice(0,start)+instrumented.slice(end+2);
  const cleanup=instrumented.indexOf("  BEGIN PERFORM set_config('app.score_history_context','',true);");
  const tail=instrumented.indexOf('\nEND;\n$function$;',cleanup);
  instrumented=instrumented.slice(0,cleanup)+instrumented.slice(tail+1);
  expect(instrumented.trim()).toBe(baseline.trim());
 });
 it('starts at real opening balances without fabricated history',async()=>{const h=await history();expect(h.items).toEqual([]);expect(h.opening_score).toBe('0');expect(h.reconciled).toBe(true);});
 it('one completed booking earns exactly existing +5 and retries add no duplicates',async()=>{
  await recalc();await db.exec(`insert into bookings values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${A}','completed',now())`);await recalc();await recalc();
  const h=await history();expect(h.items).toHaveLength(1);expect(h.items[0].difference).toBe('5.00');expect(h.items[0].reason_code).toBe('booking_completed');expect(h.items[0].booking_id).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');expect(h.reconciled).toBe(true);
 });
 it('rolling completed points expire, not a new penalty',async()=>{
  await db.exec("update bookings set completed_at=now()-interval '8 days'");await recalc();const h=await history();expect(h.items[0].reason_code).toBe('completed_expired');expect(h.items[0].booking_id).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');expect(h.items[0].difference).toBe('-5.00');expect(h.reconciled).toBe(true);
 });
 it('rating and recent activity produce one atomic multi-component change',async()=>{
  await db.exec(`update workers set rating=4.51,last_seen_at=now() where id='${A}'`);await recalc();const h=await history();expect(h.items[0].reason_code).toBe('multiple_changes');expect(h.items[0].reason_codes).toContain('rating_changed');expect(h.items[0].updated_score).toBe('37.55');expect(h.items[0].component_changes.rating.updated).toBe('22.55000000000000000000');expect(h.reconciled).toBe(true);
 });
 it('24-hour activity expires with server explanation',async()=>{await db.exec(`update workers set last_seen_at=now()-interval '25 hours' where id='${A}'`);await recalc();const h=await history();expect(h.items[0].reason_code).toBe('activity_expired');expect(h.items[0].difference).toBe('-5.00');});
 it('no ACK deductions and restored connection follow existing policy',async()=>{await db.exec(`update workers set no_ack_count=2 where id='${A}'`);await recalc();const h=await history();expect(h.items[0].reason_codes).toContain('alert_deductions_changed');expect(h.items[0].difference).toBe('-4.00');await db.exec(`update workers set last_device_ack_at=now() where id='${A}'`);await recalc();expect((await history()).items[0].difference).toBe('5.00');});
 it('0/100 bounds, rounding and unclamped components preserve reconciliation',async()=>{
  await db.exec(`update workers set last_7_days_online_hours=10000,rating=100 where id='${B}'`);await recalc(B);expect((await history(B)).current_score).toBe('100.00');
  await db.exec(`update workers set rating=0,last_7_days_online_hours=0,no_ack_count=10 where id='${B}'`);await recalc(B);expect((await history(B)).current_score).toBe('0.00');expect((await history(B)).reconciled).toBe(true);
  await db.exec(`update workers set no_ack_count=0,rating=1.23456 where id='${B}'`);await recalc(B);expect((await history(B)).current_score).toBe('6.17');expect((await history(B)).reconciled).toBe(true);
 });
 it('step-generated penalties remain excluded',async()=>{const before=(await history()).current_score;await db.exec(`insert into worker_reach_events(worker_id,reach_outcome,created_at,source,note) values('${A}','not_reached',now(),'step','retired')`);await recalc();expect((await history()).current_score).toBe(before);});
 it('concurrent queued updates retain each committed score and exact net delta',async()=>{await Promise.all([db.query('update workers set priority_score=priority_score+0.01 where id=$1',[A]),db.query('update workers set priority_score=priority_score+0.02 where id=$1',[A])]);expect((await history()).reconciled).toBe(true);expect((await history()).items[0].reason_code).toBe('recorded_adjustment');});
 it('all filters and sequence pagination are server-owned and stable',async()=>{const h=await history(A,2);expect(h.items).toHaveLength(2);expect(h.next_cursor).toBeTruthy();const next=await history(A,2,'all',null,h.next_cursor);expect(BigInt(next.items[0].sequence)<BigInt(h.next_cursor)).toBe(true);expect((await history(A,20,'earned',7)).items.every(x=>!x.difference.startsWith('-'))).toBe(true);expect((await history(A,20,'deducted',30)).items.every(x=>x.difference.startsWith('-'))).toBe(true);});
 it('worker isolation, anonymous/ambiguous/deleted accounts and invalid filters fail closed',async()=>{
  expect((await history(B)).items.every(x=>x.booking_id===null)).toBe(true);await expect(history('')).rejects.toThrow('Sign in');await expect(history(A,21)).rejects.toThrow('Invalid');
  await db.exec(`insert into workers(id,user_id,priority_score) values('33333333-3333-4333-8333-333333333333','${B}',0)`);await expect(history(B)).rejects.toThrow('Unique');
  await db.exec("delete from workers where id='33333333-3333-4333-8333-333333333333'");expect((await history(B)).available).toBe(true);
 });
 it('history cannot be modified/deleted and no anonymous reads or worker writes are granted',async()=>{
  await expect(db.exec('update worker_performance_score_history set difference=0')).rejects.toThrow('append-only');await expect(db.exec('delete from worker_performance_score_history')).rejects.toThrow('append-only');
  const r=await db.query<{allowed:boolean}>("select has_table_privilege('authenticated','worker_performance_score_history','insert') or has_function_privilege('anon','get_my_performance_score_history(integer,bigint,text,integer)','execute') allowed");expect(r.rows[0].allowed).toBe(false);
  await db.exec('grant select on workers to authenticated;alter table workers enable row level security;create policy own on workers for select to authenticated using(user_id=auth.uid()::text)');await db.query("select set_config('test.uid',$1,false)",[A]);await db.exec('set role authenticated');const own=await db.query<{worker_id:string}>('select worker_id from worker_performance_score_history');expect(own.rows.every(x=>x.worker_id===A)).toBe(true);await db.exec('reset role');
 });
 it('existing late-start deductions and reversals are explained without changing OTP rules',async()=>{
  await recalc(); // Establish exact components after the earlier direct-adjustment fixture.
  await db.exec('create or replace function _late_start_active_points(uuid) returns numeric language sql as $$select 5::numeric$$');await recalc();
  expect((await history()).items[0].reason_code).toBe('late_start_added');expect((await history()).items[0].difference).toBe('-5.00');
  await db.exec('create or replace function _late_start_active_points(uuid) returns numeric language sql as $$select 0::numeric$$');await recalc();
  expect((await history()).items[0].reason_code).toBe('late_start_reduced');expect((await history()).items[0].difference).toBe('5.00');
 });
 it('real not-reached/fault incidents and natural expiry have distinct reasons',async()=>{
  await db.exec(`insert into worker_reach_events(worker_id,reach_outcome,created_at,source,note) values('${A}','not_reached',now(),'customer','incident')`);await recalc();expect((await history()).items[0].reason_code).toBe('not_reached_added');
  await db.exec(`update worker_reach_events set created_at=now()-interval '8 days' where source='customer'`);await recalc();expect((await history()).items[0].reason_code).toBe('penalty_reduced');
  await db.exec(`insert into worker_fault_events(worker_id,created_at) values('${A}',now())`);await recalc();expect((await history()).items[0].reason_code).toBe('worker_fault_added');
  await db.exec(`update worker_fault_events set created_at=now()-interval '8 days'`);await recalc();expect((await history()).items[0].reason_code).toBe('penalty_reduced');expect((await history()).reconciled).toBe(true);
 });
 it('nested new-worker recalculation cannot overwrite its newer snapshot',async()=>{
  await db.exec(`create function _test_nested_score() returns trigger language plpgsql as $$begin update workers set priority_score=10 where id=new.id;return new;end$$;
  create trigger a_nested_test after insert on workers for each row execute function _test_nested_score();
  insert into workers(id,user_id,priority_score) values('44444444-4444-4444-8444-444444444444','44444444-4444-4444-8444-444444444444',0);`);
  const snapshot=await db.query<{score:string;sequence:string}>("select score::text score,sequence::text sequence from worker_performance_score_snapshot where worker_id='44444444-4444-4444-8444-444444444444'");
  expect(snapshot.rows[0]).toEqual({score:'10',sequence:'1'});expect((await history('44444444-4444-4444-8444-444444444444')).reconciled).toBe(true);
  await db.exec('drop trigger a_nested_test on workers;drop function _test_nested_score()');
 });
 it('active V2 is explicitly unavailable rather than a misleading mixed ledger',async()=>{await db.exec("update psv2_state set score_mode='v2'");expect((await history()).available).toBe(false);await db.exec("update psv2_state set score_mode='current'");});
 it('later calculator changes disable history rather than mislabel another policy',async()=>{await db.exec("update worker_score_history_contract set scoring_fingerprint='different'");expect((await history()).available).toBe(false);await db.exec("update worker_score_history_contract set scoring_fingerprint=md5(pg_get_functiondef('recalc_worker_priority_score_one(uuid)'::regprocedure))");});
 it('soft-deleted accounts cannot read retained history',async()=>{
  await db.exec(`update workers set deleted_at=now() where id='${B}'`);
  await expect(history(B)).rejects.toThrow('Unique');
  await db.exec(`update workers set deleted_at=null where id='${B}'`);
 });
 it('history failure cannot roll back booking completion and marks the gap',async()=>{
  await db.exec(`create function fail_history_test() returns trigger language plpgsql as $$begin raise exception 'injected';end$$;
   create trigger fail_history_test before insert on worker_performance_score_history for each row execute function fail_history_test();
   create function booking_score_test() returns trigger language plpgsql as $$begin perform recalc_worker_priority_score_one(new.worker_id);return new;end$$;
   create trigger booking_score_test after update on bookings for each row execute function booking_score_test();
   insert into bookings values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','${A}','assigned',null);
   update bookings set status='completed',completed_at=now() where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';`);
  expect((await db.query<{status:string}>("select status from bookings where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'")).rows[0].status).toBe('completed');
  expect((await history()).reconciled).toBe(false);
  expect((await db.query<{n:number}>('select count(*)::int n from worker_score_history_gaps')).rows[0].n).toBe(1);
  await db.exec('drop trigger fail_history_test on worker_performance_score_history;drop trigger booking_score_test on bookings;');
  await recalc(); expect((await history()).reconciled).toBe(false);
 });
 it('malformed observation cannot interrupt a committed worker score write',async()=>{
  await db.exec(`select set_config('app.score_history_context','not-json',false);update workers set priority_score=priority_score+1 where id='${B}';select set_config('app.score_history_context','',false);`);
  expect((await db.query<{n:number}>('select count(*)::int n from worker_score_history_gaps')).rows[0].n).toBe(2);
 });
 it('double failure in history and gap logging still preserves the worker write',async()=>{
  await db.exec(`create trigger fail_history_test before insert on worker_performance_score_history for each row execute function fail_history_test();
   create trigger fail_gap_test before insert on worker_score_history_gaps for each row execute function fail_history_test();`);
  const prior=(await history()).current_score;
  await db.exec(`update workers set priority_score=priority_score+1 where id='${A}'`);
  expect(Number((await history()).current_score)).toBe(Number(prior)+1);
  expect((await history()).reconciled).toBe(false);
  await db.exec('drop trigger fail_history_test on worker_performance_score_history;drop trigger fail_gap_test on worker_score_history_gaps');
 });
 it('migration rerun refuses to reset evidence',async()=>{
  const hash=(await db.query<{h:string}>("select md5(pg_get_functiondef('recalc_worker_priority_score_one(uuid)'::regprocedure)) h")).rows[0].h;
  await expect(db.exec(migration.replace(/<> '[a-f0-9]{32}'/,`<> '${hash}'`))).rejects.toThrow();await db.exec('rollback');
  expect((await db.query<{n:number}>('select count(*)::int n from worker_performance_score_history')).rows[0].n).toBeGreaterThan(1);
 });
 it('rollback preserves the ledger and restores the scoring baseline',async()=>{await db.exec(readFileSync('docs/score-history-backend-2026-12-19/ROLLBACK.sql','utf8'));expect((await db.query<{n:number}>('select count(*)::int n from worker_performance_score_history')).rows[0].n).toBeGreaterThan(1);});
});
