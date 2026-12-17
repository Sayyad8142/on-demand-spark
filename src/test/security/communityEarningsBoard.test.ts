// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll,afterAll,beforeEach,describe,it,expect } from 'vitest';
const sql=readFileSync(resolve(__dirname,'../../../docs/top-earners-2026-12-17/001_top_earners.sql'),'utf8');
let db:PGlite;
const A='11111111-1111-1111-1111-111111111111', B='22222222-2222-2222-2222-222222222222', C='33333333-3333-3333-3333-333333333333';
let sequence=0;
const install=async(now='2026-12-17T06:30:00Z') => db.exec(sql.replace('v_now timestamptz := now()',`v_now timestamptz := '${now}'::timestamptz`));
beforeAll(async()=> {
  db=new PGlite(); await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE TABLE workers(id uuid PRIMARY KEY,full_name text,photo_url text,priority_score numeric,community text);
    CREATE TABLE bookings(id uuid PRIMARY KEY,worker_id uuid,status text,completed_at timestamptz,is_demo boolean);
    CREATE TABLE worker_earnings(booking_id uuid UNIQUE,worker_id uuid,earning_inr int,status text);
    INSERT INTO workers VALUES ('${A}','A',null,50,'one'),('${B}','B',null,75,'one'),('${C}','C',null,90,'two');
    CREATE FUNCTION get_worker_ranking_board() RETURNS TABLE(rank int,worker_id uuid,full_name text,photo_url text,avg_rating numeric,ratings_count bigint,is_me boolean)
    LANGUAGE plpgsql STABLE AS $$BEGIN
      IF (SELECT count(*) FROM workers WHERE id=auth.uid()) <> 1 THEN RAISE EXCEPTION 'Worker account not found'; END IF;
      RETURN QUERY SELECT 1,w.id,w.full_name,w.photo_url,5::numeric,1::bigint,w.id=auth.uid() FROM workers w
        WHERE w.community=(SELECT x.community FROM workers x WHERE x.id=auth.uid());
    END$$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
  `); await install();
});
afterAll(async()=>db.close());
beforeEach(async()=> {await db.exec(`DELETE FROM worker_earnings; DELETE FROM bookings; SELECT set_config('test.uid','${A}',false);`); await install();});
async function add(at:string,amount:number|null,options:{worker?:string;status?:string;earningStatus?:string;demo?:boolean;earningWorker?:string}={}) {
  const id=`aaaaaaaa-aaaa-aaaa-aaaa-${String(++sequence).padStart(12,'0')}`, w=options.worker??A;
  await db.exec(`INSERT INTO bookings VALUES ('${id}','${w}','${options.status??'completed'}','${at}',${options.demo??false});
    ${amount===null?'':`INSERT INTO worker_earnings VALUES ('${id}','${options.earningWorker??w}',${amount},'${options.earningStatus??'paid'}');`}`);
  return id;
}
async function board() {return (await db.query<{r:{workers:any[]}}>('SELECT get_my_community_earnings_board() r')).rows[0].r.workers;}
const own=async()=> (await board()).find(w=>w.isMe);
describe('staged community earnings query',()=> {
  it('uses IST midnight, Monday and first-of-month through now',async()=> {
    await add('2026-12-16T18:29:59Z',10); await add('2026-12-16T18:30:00Z',20);
    await add('2026-12-13T18:29:59Z',30); await add('2026-12-13T18:30:00Z',40);
    await add('2026-11-30T18:29:59Z',50); await add('2026-11-30T18:30:00Z',60);
    await add('2026-12-17T06:30:00Z',70); await add('2026-12-17T06:30:01Z',80);
    expect(await own()).toMatchObject({earningsToday:90,earningsWeek:140,earningsMonth:230,jobsToday:2});
  });
  it('includes the previous month in a week crossing month/year',async()=> {
    await install('2027-01-01T06:30:00Z'); await add('2026-12-27T18:30:00Z',100); await add('2026-12-31T18:30:00Z',200);
    expect(await own()).toMatchObject({earningsToday:200,earningsWeek:300,earningsMonth:200});
  });
  it('handles Sunday/Monday rollover',async()=> {
    await install('2026-12-20T18:29:59Z'); await add('2026-12-13T18:30:00Z',100);
    expect((await own()).earningsWeek).toBe(100);
    await install('2026-12-20T18:30:00Z'); expect((await own()).earningsWeek).toBe(0);
  });
  it.each(['awaiting_payout','prepared','processing','paid','failed','held','settled_offline'])('includes %s without settlement filtering',async status => {
    await add('2026-12-17T05:00:00Z',123,{earningStatus:status}); expect((await own()).earningsToday).toBe(123);
  });
  it('excludes reversed, unknown, negative, cancelled, demo, future and wrong-worker earnings',async()=> {
    for(const options of [{earningStatus:'reversed'},{earningStatus:'invalid'},{status:'cancelled'},{demo:true},{earningWorker:B}]) await add('2026-12-17T05:00:00Z',100,options);
    await add('2026-12-17T05:00:00Z',-10); await add('2026-12-17T07:00:00Z',100);
    expect((await own()).earningsToday).toBe(0);
  });
  it('does not estimate a missing earning, but counts the completed job',async()=> {
    await add('2026-12-17T05:00:00Z',null); expect(await own()).toMatchObject({jobsToday:1,earningsToday:0});
  });
  it('keeps zero-earning workers and isolates community totals',async()=> {
    await add('2026-12-17T05:00:00Z',999,{worker:C});
    expect((await board()).map(w=>w.id).sort()).toEqual([A,B]); expect((await own()).earningsToday).toBe(0);
    await db.exec(`SELECT set_config('test.uid','${C}',false);`); expect((await board()).map(w=>w.id)).toEqual([C]);
  });
  it('rejects unsigned/unknown callers and anonymous function execution',async()=> {
    await db.exec("SELECT set_config('test.uid','',false)"); await expect(board()).rejects.toThrow('Sign in required');
    await db.exec("SELECT set_config('test.uid','44444444-4444-4444-4444-444444444444',false)"); await expect(board()).rejects.toThrow('Worker account not found');
    const r=await db.query<{ok:boolean}>("SELECT has_function_privilege('anon','get_my_community_earnings_board()','execute') ok"); expect(r.rows[0].ok).toBe(false);
  });
  it('does not duplicate earnings on repeated reads and returns no private records',async()=> {
    const id=await add('2026-12-17T05:00:00Z',100);
    await expect(db.exec(`INSERT INTO worker_earnings VALUES ('${id}','${A}',100,'paid')`)).rejects.toThrow();
    expect((await own()).earningsToday).toBe(100); expect((await own()).earningsToday).toBe(100);
    expect(Object.keys(await own()).sort()).toEqual(['id','full_name','photo_url','isMe','reviewCount','reviewAverage','level','jobsToday','earningsToday','earningsWeek','earningsMonth'].sort());
  });
});