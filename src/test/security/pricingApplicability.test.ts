// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
const root = resolve(__dirname,'../../../docs/pricing-applicability-2026-12-18');
const read = (name:string) => readFileSync(resolve(root,name),'utf8');
const install = read('001_metadata.sql'), rollback = read('ROLLBACK.sql');
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
let db:PGlite;
async function result() { return (await db.query<{r:any}>('SELECT get_my_service_pricing() r')).rows[0].r; }
const stable=(r:any)=> { const copy=structuredClone(r); delete copy.generated_at; delete copy.revision; for(const c of copy.communities) delete c.slot_adjustments_by_service; return copy; };
beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA worker_pricing_private;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE TYPE maid_task AS ENUM ('floor_cleaning','dish_washing');
    CREATE TABLE workers(id uuid,user_id text,communities text[],preferred_payout_method text);
    CREATE TABLE communities(id uuid,value text,name text,is_active boolean,platform_fee_percent numeric,updated_at timestamptz DEFAULT now());
    CREATE TABLE maid_pricing_tasks(flat_size text,task maid_task,price_inr int,community text,active boolean,updated_at timestamptz DEFAULT now());
    CREATE TABLE dish_intensity_pricing(intensity text,label text,description text,extra_inr int,community text,updated_at timestamptz DEFAULT now());
    CREATE TABLE bathroom_pricing_settings(unit_price_inr int,glass_partition_price_inr int,community text,updated_at timestamptz DEFAULT now());
    CREATE TABLE slot_surge_pricing(community_id uuid,service_key text,slot_time time,surge_amount int,is_active boolean,updated_at timestamptz DEFAULT now());
    CREATE TABLE dynamic_pricing_tiers(id uuid,min_completed int,max_completed int,surcharge_inr int,is_active boolean,updated_at timestamptz DEFAULT now());
    CREATE TABLE profiles(id uuid,flat_id uuid,community text,community_id uuid);
    CREATE TABLE flats(id uuid,flat_size text);
    CREATE TABLE ops_settings(key text,value text);
    CREATE TABLE bookings(id uuid DEFAULT gen_random_uuid(), worker_id uuid,status text,worker_collected_payment boolean,
      user_id uuid,assignment_method text DEFAULT 'manual',flat_size text DEFAULT '2BHK',community text DEFAULT 'one',
      service_type text,booking_type text,scheduled_time time,maid_tasks maid_task[] DEFAULT ARRAY['floor_cleaning']::maid_task[],
      dish_intensity text,dish_intensity_extra_inr int,bathroom_count int DEFAULT 1,has_glass_partition boolean DEFAULT false,
      glass_partition_fee int,base_price_inr int,loyalty_surge_amount int,loyalty_surcharge_inr int,loyalty_tier_id uuid,
      completed_count_at_booking int,surcharge_amount int,slot_surge_amount int,slot_surge_time time,surcharge_reason text,
      price_inr int,payment_status text DEFAULT 'pending');
    CREATE FUNCTION get_user_post_launch_completed_count(uuid) RETURNS int LANGUAGE sql AS $$SELECT 0$$;
    CREATE FUNCTION get_loyalty_tier_for_count(int) RETURNS dynamic_pricing_tiers LANGUAGE sql AS $$SELECT t FROM dynamic_pricing_tiers t WHERE is_active LIMIT 1$$;
    GRANT USAGE ON SCHEMA public,auth,worker_pricing_private TO authenticated,service_role;
    INSERT INTO workers VALUES ('${A}','${A}',ARRAY['one'],null),('${B}','${B}',ARRAY['two'],null);
    INSERT INTO communities(id,value,name,is_active,platform_fee_percent) VALUES ('${A}','one','One',true,15),('${B}','two','Two',true,0);
    INSERT INTO maid_pricing_tasks VALUES ('2BHK','floor_cleaning',100,'',true,now()),('2BHK','dish_washing',100,'',true,now());
    INSERT INTO dish_intensity_pricing VALUES ('light','Light','Light work',0,'',now()),('medium','Medium','Medium work',30,'',now()),('heavy','Heavy','Heavy work',50,'',now());
    INSERT INTO bathroom_pricing_settings VALUES (250,30,'',now());
    INSERT INTO dynamic_pricing_tiers VALUES ('${A}',0,null,0,true,now());
    INSERT INTO ops_settings VALUES ('dynamic_pricing_launch_date','2026-01-01');
    INSERT INTO slot_surge_pricing VALUES ('${A}','maid','07:00',20,true,now()),('${A}','bathroom_cleaning','07:00',-10,true,now()),('${A}','maid','08:00',999,false,now()),('${A}','maid','09:00',0,true,now()),('${B}','maid','07:00',999,true,now());
  `);
  for(const name of ['reader','wrapper','booking-trigger','payout-core']) await db.exec(read(`BEFORE-${name}.sql`));
  await db.exec(`REVOKE ALL ON FUNCTION worker_pricing_private.my_pricing_v1(),public.get_my_service_pricing() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION worker_pricing_private.my_pricing_v1(),public.get_my_service_pricing() TO authenticated,service_role;
    CREATE TRIGGER pricing BEFORE INSERT ON bookings FOR EACH ROW EXECUTE FUNCTION enforce_booking_flat_size_and_price();`);
});
afterAll(async()=>db.close());
beforeEach(async()=>{ await db.exec(read('BEFORE-reader.sql')); await db.exec(`RESET ROLE; SELECT set_config('test.uid','${A}',false);`); });
describe('prepared pricing metadata correction against captured production functions',()=>{
  it('installs exact guarded SQL and preserves every old field, amount and discrepancy',async()=>{
    const before=await result(); await db.exec(install); const after=await result();
    expect(stable(after)).toEqual(stable(before));
    expect(after.communities[0].slot_adjustments_apply_to).toBe('scheduled');
    expect(after.communities[0].slot_adjustments_by_service).toEqual({schema_version:'service-slot-applicability-v1',maid:'instant_and_scheduled',bathroom_cleaning:'scheduled'});
    expect(after.revision).not.toBe(before.revision);
  });
  it('preserves active-only slots, signed amounts, commission and community isolation',async()=>{
    await db.exec(install); const a=await result(); expect(a.communities.map((c:any)=>c.community)).toEqual(['one']);
    expect(a.communities[0].commission_percent).toBe(15);
    expect(a.communities[0].slot_adjustments.map((r:any)=>r.adjustment_inr)).toEqual([-10,20,0]);
    await db.exec(`SELECT set_config('test.uid','${B}',false)`); const b=await result();
    expect(b.communities.map((c:any)=>c.community)).toEqual(['two']); expect(b.communities[0].slot_adjustments[0].adjustment_inr).toBe(999);
  });
  it('rejects anonymous grants, unsigned, missing-worker and ambiguous-worker identities',async()=>{
    await db.exec(install);
    const r=await db.query<{ok:boolean}>("SELECT has_function_privilege('anon','get_my_service_pricing()','execute') ok"); expect(r.rows[0].ok).toBe(false);
    await db.exec("SELECT set_config('test.uid','',false)"); await expect(result()).rejects.toThrow('NOT_AUTHENTICATED');
    await db.exec("SELECT set_config('test.uid','33333333-3333-3333-3333-333333333333',false)"); await expect(result()).rejects.toThrow('WORKER_NOT_FOUND');
    await db.exec(`SELECT set_config('test.uid','${A}',false); INSERT INTO workers VALUES ('${B}','${A}',ARRAY['two'],null)`);
    await expect(result()).rejects.toThrow('WORKER_IDENTITY_AMBIGUOUS'); await db.exec(`DELETE FROM workers WHERE id='${B}' AND user_id='${A}'`);
  });
  it('authenticated reader retains definer-only base-table access and fixed search path',async()=>{
    await db.exec(install); await db.exec('SET ROLE authenticated'); expect((await result()).communities).toHaveLength(1);
    await expect(db.query('SELECT * FROM slot_surge_pricing')).rejects.toThrow('permission denied'); await db.exec('RESET ROLE');
  });
  it('isolated rollback restores the exact original definition',async()=>{
    const before=await result(); await db.exec(install); await db.exec(rollback); expect(stable(await result())).toEqual(stable(before));
    const r=await db.query<{fp:string}>("SELECT md5(pg_get_functiondef('worker_pricing_private.my_pricing_v1()'::regprocedure)) fp"); expect(r.rows[0].fp).toBe('c0ce090231dabd40b3281d5837f7e6af');
  });
  it('guards refuse reinstallation or rollback over intervening edits',async()=>{
    await db.exec(install); await expect(db.exec(install)).rejects.toThrow('PRICING_DEPENDENCY_CHANGED'); await db.exec('ROLLBACK');
    await db.exec(read('BEFORE-reader.sql')); await expect(db.exec(rollback)).rejects.toThrow('PRICING_READER_CHANGED'); await db.exec('ROLLBACK');
  });
  it.each(['scheduled','instant'])('unchanged Maid trigger applies %s slot adjustments',async kind=>{
    await db.exec(install);
    const time=kind==='instant'?"(date_trunc('hour',now() AT TIME ZONE 'Asia/Kolkata')+(floor(extract(minute FROM now() AT TIME ZONE 'Asia/Kolkata')/30)*30)*interval '1 minute')::time":"'07:00'::time";
    if(kind==='instant') await db.exec(`DELETE FROM slot_surge_pricing WHERE community_id='${A}' AND service_key='maid'; INSERT INTO slot_surge_pricing VALUES ('${A}','maid',${time},20,true,now());`);
    const r=await db.query<{price_inr:number;slot_surge_amount:number}>(`INSERT INTO bookings(user_id,service_type,booking_type,scheduled_time) VALUES ('${A}','maid','${kind}',${time}) RETURNING price_inr,slot_surge_amount`);
    expect(r.rows[0]).toEqual({price_inr:120,slot_surge_amount:20});
    if(kind==='instant') await db.exec(`DELETE FROM slot_surge_pricing WHERE community_id='${A}' AND service_key='maid'; INSERT INTO slot_surge_pricing VALUES ('${A}','maid','07:00',20,true,now()),('${A}','maid','08:00',999,false,now()),('${A}','maid','09:00',0,true,now());`);
  });
  it.each([['scheduled',240,-10],['instant',250,0]])('unchanged Bathroom %s pricing matches metadata',async(kind,price,slot)=>{
    await db.exec(install); const r=await db.query<{price_inr:number;slot_surge_amount:number}>(`INSERT INTO bookings(user_id,service_type,booking_type,scheduled_time) VALUES ('${A}','bathroom_cleaning','${kind}','07:00') RETURNING price_inr,slot_surge_amount`);
    expect(r.rows[0]).toEqual({price_inr:price,slot_surge_amount:slot});
  });
});
