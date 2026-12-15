// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, afterAll, expect, it } from 'vitest';
const dir = resolve(__dirname, '../../../docs/step-counter-removal-2026-12-15/database');
let db: PGlite;
const W='11111111-1111-1111-1111-111111111111';
beforeAll(async () => {
  db=new PGlite();
  await db.exec(`CREATE TABLE workers(id uuid PRIMARY KEY,last_heartbeat_at timestamptz,no_ack_count int,
    fcm_token text,notification_permission_granted boolean,reachability_status text,reachability_score int,
    is_available boolean DEFAULT true,priority_score numeric DEFAULT 70);
    INSERT INTO workers(id,last_heartbeat_at,no_ack_count,fcm_token,notification_permission_granted)
      VALUES ('${W}',now()-interval '30 minutes',0,'simulated-token',true);`);
  await db.exec(readFileSync(resolve(dir,'baseline/compute_worker_reachability.sql'),'utf8'));
  await db.exec(readFileSync(resolve(dir,'final/003_final_connectivity_thresholds.sql'),'utf8'));
});
afterAll(async () => { await db.close(); });
it('tolerates a deferred existing WorkManager heartbeat without changing availability or priority',async()=>{
  await db.exec(`SELECT compute_worker_reachability('${W}');`);
  expect((await db.query('SELECT reachability_status,reachability_score,is_available,priority_score FROM workers')).rows[0])
    .toEqual({reachability_status:'healthy',reachability_score:100,is_available:true,priority_score:'70'});
});
it('keeps missing push token a real connectivity failure, not manual OFF',async()=>{
  await db.exec(`UPDATE workers SET fcm_token=null; SELECT compute_worker_reachability('${W}');`);
  expect((await db.query('SELECT reachability_status,is_available FROM workers')).rows[0])
    .toEqual({reachability_status:'unreachable',is_available:true});
});
it('preserves notification-permission and missed-ACK scoring independently of physical movement',async()=>{
  await db.exec(`UPDATE workers SET fcm_token='simulated-token',no_ack_count=5,notification_permission_granted=false;
    SELECT compute_worker_reachability('${W}');`);
  expect((await db.query('SELECT reachability_status,reachability_score FROM workers')).rows[0])
    .toEqual({reachability_status:'risky',reachability_score:50});
});
it.each([
  ['44 minutes',100,'healthy'],
  ['46 minutes',75,'healthy'],
  ['5 hours',75,'healthy'],
  ['7 hours',50,'risky'],
])('proposed %s age assessment preserves manual availability and priority',async(age,score,status)=>{
  await db.exec(`UPDATE workers SET last_heartbeat_at=now()-interval '${age}',
    fcm_token='simulated-token',no_ack_count=0,notification_permission_granted=true;
    SELECT compute_worker_reachability('${W}');`);
  expect((await db.query('SELECT reachability_status,reachability_score,is_available,priority_score FROM workers')).rows[0])
    .toEqual({reachability_status:status,reachability_score:score,is_available:true,priority_score:'70'});
});
