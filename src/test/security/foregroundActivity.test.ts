import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { describe, it, beforeAll, afterAll, expect } from 'vitest';
let db: PGlite;
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222';
let next = 1;
async function record(worker: string | null, date: string | null, id = `aaaaaaaa-aaaa-4aaa-8aaa-${String(next++).padStart(12,'0')}`) {
  await db.query("select set_config('test.uid',$1,false)",[worker ?? '']);
  const r=await db.query<{r: {success:boolean;code?:string}}> ('select public.record_verified_app_open_observed($1::timestamptz,$2::uuid) r',[date,id]); return r.rows[0].r;
}
beforeAll(async () => {
  db=new PGlite(); await db.exec(`create role authenticated; create role anon; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create table public.workers(id uuid primary key,user_id text,deleted_at timestamptz,last_verified_app_open_at timestamptz,notification_health text default 'unchanged');
    insert into workers(id,user_id) values('${A}','${A}'),('${B}','${B}');
    create function public._my_worker_id() returns uuid language sql set search_path='public' as $$select id from workers where user_id=auth.uid()::text and deleted_at is null$$;
    create function public.is_admin() returns boolean language sql as $$select false$$;`);
  await db.exec(readFileSync('docs/connectivity-corrections-2026-12-17/001_observed_activity.sql','utf8'));
},30_000);
afterAll(async () => { await db.close(); });
describe('additive foreground observation contract', () => {
  it('retains original delayed observation separately from receipt time', async () => {
    const date=new Date(Date.now()-48*3600_000).toISOString(); expect((await record(A,date)).success).toBe(true);
    const r=await db.query<{different:boolean}>('select last_observed_open_at < last_open_received_at different from worker_foreground_activity where worker_id=$1',[A]); expect(r.rows[0].different).toBe(true);
  });
  it('delayed older requests cannot overwrite newer activity', async () => {
    const fresh=new Date(Date.now()-3600_000).toISOString(); await record(A,fresh); await record(A,new Date(Date.now()-24*3600_000).toISOString());
    const r=await db.query<{d:string}>('select last_observed_open_at::text d from worker_foreground_activity where worker_id=$1',[A]); expect(Date.parse(r.rows[0].d)).toBe(Date.parse(fresh));
  });
  it('idempotent retry retains original receipt and rejects changed or cross-account replay', async () => {
    const date=new Date(Date.now()-3600_000).toISOString(),id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; await record(A,date,id);
    expect((await record(A,date,id)).success).toBe(true); expect((await record(B,date,id)).code).toBe('INVALID_REPLAY'); expect((await record(A,new Date().toISOString(),id)).code).toBe('INVALID_REPLAY');
    const r=await db.query<{n:number}>('select count(*)::int n from worker_foreground_open_events where event_id=$1',[id]); expect(r.rows[0].n).toBe(1);
  });
  it('anonymous and deleted workers cannot record', async () => {
    expect((await record(null,new Date().toISOString())).code).toBe('UNAUTHORIZED'); await db.query('update workers set deleted_at=now() where id=$1',[B]); expect((await record(B,new Date().toISOString())).code).toBe('UNAUTHORIZED');
  });
  it('unknown dates, implausible future and too-old observations are rejected without backfill', async () => {
    for (const date of [null,new Date(Date.now()+10*60_000).toISOString(),new Date(Date.now()-8*24*3600_000).toISOString()]) expect((await record(A,date)).code).toBe('INVALID_OBSERVATION');
  });
  it('legacy worker activity and delivery-health fields stay unchanged', async () => {
    const r=await db.query<{last_verified_app_open_at:null;notification_health:string}>('select last_verified_app_open_at,notification_health from workers'); expect(r.rows.every(x=>x.last_verified_app_open_at===null && x.notification_health==='unchanged')).toBe(true);
  });
  it('anonymous EXECUTE and direct authenticated writes are denied, RLS is enabled', async () => {
    const r=await db.query<{allowed:boolean}>("select has_function_privilege('anon','record_verified_app_open_observed(timestamptz,uuid)','execute') allowed"); expect(r.rows[0].allowed).toBe(false);
    const tables=await db.query<{ok:boolean}>("select bool_and(relrowsecurity) ok from pg_class where relname in ('worker_foreground_activity','worker_foreground_open_events')"); expect(tables.rows[0].ok).toBe(true);
    const w=await db.query<{allowed:boolean}>("select has_table_privilege('authenticated','worker_foreground_activity','update') allowed"); expect(w.rows[0].allowed).toBe(false);
  });
});
