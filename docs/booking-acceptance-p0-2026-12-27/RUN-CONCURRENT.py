"""Real local PostgreSQL, independent clients. Refuses non-local database targets."""
import concurrent.futures, json, os, subprocess, threading
from pathlib import Path
root=Path(os.environ.get('ACCEPTANCE_SOURCE','/dev-server'))/'docs/booking-acceptance-p0-2026-12-27'
socket=os.environ['ACCEPTANCE_PG_SOCKET']
assert socket.startswith('/tmp/didi-acceptance-pg.')
cmd=[os.environ['ACCEPTANCE_PSQL'],'-h',socket,'-p','6547','-U','nobody','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1']
def query(sql):
 p=subprocess.run(cmd+['-c',sql],capture_output=True,text=True,check=True)
 return p.stdout.strip().splitlines()
def file(name):
 subprocess.run(cmd+['-f',str(root/name)],check=True,stdout=subprocess.DEVNULL)
def patched():
 s=(root/'001_ADMIN_REVIEW_ONLY.sql').read_text()
 query(s[s.index('CREATE OR REPLACE FUNCTION public.accept_booking_authoritative'):s.rindex('COMMIT;')])
w1='11111111-1111-4111-8111-111111111111';w2='22222222-2222-4222-8222-222222222222'
u1='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';u2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
b1='33333333-3333-4333-8333-333333333331';b2='33333333-3333-4333-8333-333333333332'
r1='44444444-4444-4444-8444-444444444441';r2='44444444-4444-4444-8444-444444444442'
def seed(same_worker):
 query(f"""truncate workers,bookings,booking_requests,booking_events,booking_status_history,ops_alerts;
 insert into workers(id,user_id,full_name) values('{w1}','{u1}','Synthetic One'),('{w2}','{u2}','Synthetic Two');
 insert into bookings(id) values('{b1}'),('{b2}');
 insert into booking_requests(id,booking_id,worker_id,timeout_at) values('{r1}','{b1}','{w1}',now()+interval '60 seconds'),('{r2}','{b2 if same_worker else b1}','{w1 if same_worker else w2}',now()+interval '60 seconds');""")
def pair(same_worker):
 barrier=threading.Barrier(2)
 def run(uid,b,r):
  barrier.wait()
  # Hold the assignment uncommitted so the other independent client overlaps it.
  out=query(f"BEGIN;select set_config('test.uid','{uid}',true);select try_accept_booking_v2('{b}','{r}',1);select pg_sleep(0.15);COMMIT;")
  return next(json.loads(x) for x in out if x.startswith('{'))
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  a=pool.submit(run,u1,b1,r1)
  b=pool.submit(run,u1 if same_worker else u2,b2 if same_worker else b1,r2)
  result=[a.result(),b.result()]
 return result
file('ISOLATED-SCHEMA.sql')
for f in ['accept_booking_authoritative','_validate_offer_action','try_accept_booking_v2']:file('baseline/'+f+'.sql')
seed(True); before=pair(True)
assert sum(r['success'] is True for r in before)==2, before
print('BEFORE: two independent clients can assign different bookings to one worker')
patched()
results=[]
for n in range(30):
 same=n%2==0;seed(same);r=pair(same)
 assert sum(x['success'] is True for x in r)==1, r
 assigned=int(query('select count(*) from bookings where worker_id is not null')[0])
 assert assigned==1,assigned
 results.append({'scenario':'same-worker/different-bookings' if same else 'different-workers/same-booking','successes':1,'assignments':assigned})
seed(False);r=pair(False)
# Winner's exact retry must only acknowledge, never write another accepted event.
uid=u1 if r[0]['success'] else u2;rid=r1 if r[0]['success'] else r2
out=query(f"select set_config('test.uid','{uid}',false);select try_accept_booking_v2('{b1}','{rid}',1)")
repeat=next(json.loads(x) for x in out if x.startswith('{'))
assert repeat['already_accepted'] is True
assert int(query("select count(*) from booking_events where type='accepted'")[0])==1
report={'baseline_two_assignments_reproduced':True,'concurrent_pairs':31,'concurrent_attempts':62,'after_pairs_all_single_assignment':True,'exact_retry_idempotent':True,'engine':'PostgreSQL 18, separate client processes, loopback socket','results':results}
Path(os.environ['ACCEPTANCE_CONCURRENCY_REPORT']).write_text(json.dumps(report,indent=2))
print('AFTER: 62 concurrent attempts, one assignment per pair, exact winner retry idempotent')
