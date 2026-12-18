-- PREPARED ONLY. Requires separate owner approval before production execution.
BEGIN;
DO $guard$ BEGIN
  IF md5(pg_get_functiondef('worker_pricing_private.my_pricing_v1()'::regprocedure)) <> 'c0ce090231dabd40b3281d5837f7e6af' THEN RAISE EXCEPTION 'PRICING_DEPENDENCY_CHANGED: worker_pricing_private.my_pricing_v1()'; END IF;
  IF md5(pg_get_functiondef('public.get_my_service_pricing()'::regprocedure)) <> 'a9cea8371b4f4c8fdca3c65aacd54d34' THEN RAISE EXCEPTION 'PRICING_DEPENDENCY_CHANGED: public.get_my_service_pricing()'; END IF;
  IF md5(pg_get_functiondef('public.enforce_booking_flat_size_and_price()'::regprocedure)) <> 'ef4a0fc0a61ab4ec54e557a563690a2e' THEN RAISE EXCEPTION 'PRICING_DEPENDENCY_CHANGED: public.enforce_booking_flat_size_and_price()'; END IF;
  IF md5(pg_get_functiondef('public._create_worker_payout_core(uuid,text)'::regprocedure)) <> 'c48fceffca89d3195687c4ab7e5fdfa8' THEN RAISE EXCEPTION 'PRICING_DEPENDENCY_CHANGED: public._create_worker_payout_core(uuid,text)'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION worker_pricing_private.my_pricing_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_n int; v_comms text[]; out jsonb := '[]'; c record;
  maid jsonb; combined jsonb; dish jsonb; bath jsonb; slots jsonb; disc jsonb; b record; v_last timestamptz; body jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED' USING ERRCODE='28000'; END IF;
  SELECT count(*), max(communities) INTO v_n, v_comms FROM public.workers WHERE user_id = v_uid::text;
  IF v_n = 0 THEN RAISE EXCEPTION 'WORKER_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_n > 1 THEN RAISE EXCEPTION 'WORKER_IDENTITY_AMBIGUOUS' USING ERRCODE='42501'; END IF;

  FOR c IN SELECT id, value, name, platform_fee_percent pct FROM public.communities
            WHERE is_active AND value = ANY(coalesce(v_comms,'{}')) ORDER BY name LOOP
    IF c.pct IS NULL OR c.pct NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'COMMISSION_UNAVAILABLE'; END IF;
    disc := '[]';
    WITH sizes AS (SELECT DISTINCT flat_size FROM public.maid_pricing_tasks WHERE active AND community IN (c.value,'')),
    p AS (SELECT s.flat_size, t.task::text task, r.price_inr, r.community
          FROM sizes s CROSS JOIN (VALUES ('dish_washing'::public.maid_task),('floor_cleaning'::public.maid_task)) t(task)
          LEFT JOIN LATERAL (SELECT m.price_inr, m.community FROM public.maid_pricing_tasks m
              WHERE m.active AND m.flat_size=s.flat_size AND m.task=t.task AND m.community IN (c.value,'')
              ORDER BY (m.community=c.value) DESC LIMIT 1) r ON true)
    SELECT coalesce(jsonb_agg(jsonb_build_object('flat_size',flat_size,'task',task,
             'price_inr',coalesce(price_inr,100),
             'source',CASE WHEN community=c.value THEN 'community' WHEN community='' THEN 'global' ELSE 'fallback' END,
             'worker_estimate_inr',coalesce(price_inr,100)-floor(coalesce(price_inr,100)*c.pct/100)::int) ORDER BY flat_size, task),'[]')
      INTO maid FROM p;
    SELECT coalesce(jsonb_agg(jsonb_build_object('flat_size',fs,'price_inr',tot,'worker_estimate_inr',tot-floor(tot*c.pct/100)::int) ORDER BY fs),'[]')
      INTO combined FROM (SELECT e->>'flat_size' fs, sum((e->>'price_inr')::int)::int tot FROM jsonb_array_elements(maid) e GROUP BY 1) x;
    SELECT disc || coalesce(jsonb_agg(jsonb_build_object('item','maid_'||(e->>'flat_size')||'_'||(e->>'task'),'issue','Not configured; bookings charge the Rs100 fallback')),'[]')
      INTO disc FROM jsonb_array_elements(maid) e WHERE e->>'source'='fallback';

    SELECT coalesce(jsonb_agg(jsonb_build_object('intensity',v.i,'label',d.label,'description',d.description,
             'extra_inr',d.extra_inr,'charged_today_inr',v.chg,'matches',d.extra_inr IS NOT DISTINCT FROM v.chg) ORDER BY v.chg),'[]')
      INTO dish FROM (VALUES ('light',0),('medium',30),('heavy',50)) v(i,chg)
      LEFT JOIN LATERAL (SELECT * FROM public.dish_intensity_pricing x WHERE x.intensity=v.i AND x.community IN (c.value,'')
                          ORDER BY (x.community=c.value) DESC LIMIT 1) d ON true;
    SELECT disc || coalesce(jsonb_agg(jsonb_build_object('item','dish_'||(e->>'intensity'),
             'issue',format('Admin shows Rs%s but bookings charge Rs%s',coalesce(e->>'extra_inr','none'),e->>'charged_today_inr'))),'[]')
      INTO disc FROM jsonb_array_elements(dish) e WHERE NOT (e->>'matches')::boolean;

    SELECT x.unit_price_inr u, x.glass_partition_price_inr g, x.community cm INTO b FROM public.bathroom_pricing_settings x
      WHERE x.community IN (c.value,'') ORDER BY (x.community=c.value) DESC LIMIT 1;
    bath := jsonb_build_object('unit_price_inr',coalesce(b.u,250),'glass_partition_price_inr',b.g,
      'source',CASE WHEN b.cm=c.value THEN 'community' WHEN b.cm='' THEN 'global' ELSE 'fallback' END,
      'glass_charged_today_inr',30,'glass_matches',b.g IS NOT DISTINCT FROM 30);
    IF b.g IS DISTINCT FROM 30 THEN disc := disc || jsonb_build_array(jsonb_build_object('item','glass_cleaning','issue',format('Admin shows Rs%s but bookings charge Rs30 per bathroom',coalesce(b.g::text,'none')))); END IF;
    IF b.u IS NULL THEN disc := disc || jsonb_build_array(jsonb_build_object('item','bathroom','issue','Not configured; bookings charge the Rs250 fallback')); END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object('service',service_key,'slot_time',to_char(slot_time,'HH24:MI:SS'),'adjustment_inr',surge_amount) ORDER BY service_key, slot_time),'[]')
      INTO slots FROM public.slot_surge_pricing WHERE community_id=c.id AND is_active
       AND slot_time >= '07:00' AND slot_time < '19:00' AND extract(minute FROM slot_time)::int % 30 = 0;
    IF jsonb_array_length(slots) > 0 THEN
      disc := disc || jsonb_build_array(jsonb_build_object('item','instant_slot_adjustment','issue','Slot adjustments are applied to scheduled bookings only today'));
    END IF;

    out := out || jsonb_build_array(jsonb_build_object('community',c.value,'community_name',c.name,'commission_percent',c.pct,
      'maid',maid,'combined',combined,'dish_extras',dish,'bathroom',bath,'slot_adjustments',slots,
      'slot_adjustments_apply_to','scheduled',
      'slot_adjustments_by_service',jsonb_build_object(
        'schema_version','service-slot-applicability-v1',
        'maid','instant_and_scheduled','bathroom_cleaning','scheduled'),
      'discrepancies',disc));
  END LOOP;

  SELECT GREATEST((SELECT max(updated_at) FROM public.maid_pricing_tasks),(SELECT max(updated_at) FROM public.dish_intensity_pricing),
    (SELECT max(updated_at) FROM public.bathroom_pricing_settings),(SELECT max(updated_at) FROM public.dynamic_pricing_tiers),
    (SELECT max(updated_at) FROM public.slot_surge_pricing),(SELECT max(updated_at) FROM public.communities)) INTO v_last;
  body := jsonb_build_object('communities',out,
    'loyalty_tiers',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'min_completed',min_completed,'max_completed',max_completed,'surcharge_inr',surcharge_inr) ORDER BY min_completed) FROM public.dynamic_pricing_tiers WHERE is_active),'[]'));
  RETURN body || jsonb_build_object('version','worker-service-pricing-v1','revision',md5(body::text),
    'generated_at',now(),'last_updated_at',v_last,
    'pricing_interval_minutes',30,'booking_availability_interval_minutes',30,'quarter_hour_pricing_enabled',false,
    'missing_slot_adjustment_policy','missing_zero_legacy',
    'loyalty_note','Loyalty amount belongs to each customer booking and is included in the booking price.',
    'earnings_note','worker_estimate_inr is an estimate (price minus community commission), not a guaranteed earning. Actual earnings are fixed per booking.');
END $function$;
COMMIT;
