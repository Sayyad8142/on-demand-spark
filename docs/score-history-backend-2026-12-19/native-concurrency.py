"""Selected-schema isolated PostgreSQL rehearsal; never connects to production.
Run with SCORE_TEST_PG_BIN pointing to PostgreSQL 17 bin. Root + runuser are required.
This is not restored production data or a full business-trigger certification.
"""
from pathlib import Path
import subprocess, os, tempfile, re, json, concurrent.futures
ROOT=Path(__file__).resolve().parents[2]
BIN=Path(os.environ['SCORE_TEST_PG_BIN'])
BASE=Path(tempfile.mkdtemp(prefix='score-history-pg-',dir='/tmp'))
os.chmod(BASE,0o777)
DATA=BASE/'data'; SOCKET=BASE/'socket'; SOCKET.mkdir(mode=0o777); os.chmod(SOCKET,0o777)
A='11111111-1111-4111-8111-111111111111'; B='22222222-2222-4222-8222-222222222222'
def service(*args):return subprocess.run(['runuser','-u','nobody','--',str(BIN/args[0]),*map(str,args[1:])],check=True,capture_output=True,text=True)
def sql(q):
 p=subprocess.run([str(BIN/'psql'),'-h',str(SOCKET),'-p','55432','-U','test_owner','-d','postgres','-X','-At','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True)
 if p.returncode:raise RuntimeError(p.stderr)
 return p.stdout.strip()
def check(name,condition):
 assert condition,name
 results.append(name)
results=[];started=False
try:
 service('initdb','-D',DATA,'-U','test_owner','-A','trust','--no-locale')
 service('pg_ctl','-D',DATA,'-l',BASE/'server.log','-o',f"-k {SOCKET} -p 55432 -c listen_addresses='' -c max_connections=30",'-w','start');started=True
 src=(ROOT/'src/test/security/scoreHistoryRecordingSafety.test.ts').read_text()
 fixture=re.search(r'db=new PGlite\(\);await db.exec\(`(.*?)`\);',src,re.S).group(1).replace('${A}',A).replace('${B}',B)
 sql(fixture);sql((ROOT/'docs/score-history-backend-2026-12-19/BASELINE.sql').read_text())
 h=sql("select md5(pg_get_functiondef('recalc_worker_priority_score_one(uuid)'::regprocedure));")
 candidate=(ROOT/'docs/score-history-backend-2026-12-19/001_history.sql').read_text()
 sql(re.sub(r"<> '[a-f0-9]{32}'",f"<> '{h}'",candidate,count=1))
 check('opening balances are not manufactured point changes',sql("select count(*) from worker_performance_score_history where event_type='score_change';")=='0')
 sql(f"update workers set priority_score=39 where id='{A}';")
 before=int(sql(f"select count(*) from worker_performance_score_history where worker_id='{A}';"))
 def writer(i):return sql(f"begin;update workers set priority_score=priority_score+1 where id='{A}';select pg_sleep(0.02);commit;")
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:list(pool.map(writer,range(8)))
 check('eight separate concurrent sessions preserve all eight changes',int(sql(f"select count(*) from worker_performance_score_history where worker_id='{A}';"))==before+8)
 check('no duplicate event sequences and actual score 47',sql(f"select count(*)=count(distinct sequence) and max(updated_score)=47 from worker_performance_score_history where worker_id='{A}';")=='t')
 sql(f"grant select on workers to authenticated;alter table workers enable row level security;create policy own on workers for select to authenticated using(user_id=auth.uid()::text and deleted_at is null);")
 check('authenticated own-worker RLS hides another worker',sql(f"begin;set local role authenticated;select set_config('test.uid','{B}',true);select count(*) from worker_performance_score_history where worker_id='{A}';commit;").splitlines()[-2]=='0')
 sql(f"create function fail_history_native() returns trigger language plpgsql as $$begin raise exception 'injected failure';end$$;create trigger fail_history_native before insert on worker_performance_score_history for each row execute function fail_history_native();create function completion_native() returns trigger language plpgsql as $$begin perform recalc_worker_priority_score_one(new.worker_id);return new;end$$;create trigger completion_native after update on bookings for each row execute function completion_native();insert into bookings values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{A}','assigned',null);update bookings set status='completed',completed_at=now() where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';")
 check('booking completion survives history insertion exception',sql("select status from bookings where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';")=='completed')
 check('official calculator still updates score despite history failure',sql(f"select priority_score from workers where id='{A}';")=='5.00')
 check('gap remains visible and is not reconstructed as a later event',sql(f"select count(*) from worker_score_history_gaps where worker_id='{A}';")=='1')
 sql('drop trigger fail_history_native on worker_performance_score_history;')
 check('own-reader cannot certify failed history',json.loads(sql(f"select set_config('test.uid','{A}',false);select get_my_performance_score_history();").splitlines()[-1])['history_complete'] is False)
 sql((ROOT/'docs/score-history-backend-2026-12-19/ROLLBACK.sql').read_text())
 check('rollback retains evidence and restores original scorer',sql("select count(*)>0 from worker_performance_score_history;")=='t' and sql("select md5(pg_get_functiondef('recalc_worker_priority_score_one(uuid)'::regprocedure));")==h)
 print(json.dumps({'status':'passed','checks':results,'sessions':8,'scope':'isolated selected schema, not full restored production'},indent=2))
finally:
 if started:service('pg_ctl','-D',DATA,'-m','fast','-w','stop')
