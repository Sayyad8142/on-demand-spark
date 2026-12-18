CREATE OR REPLACE FUNCTION public.enforce_booking_flat_size_and_price()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_flat_id uuid;
  v_flat_size text;
  v_community text;
  v_community_id uuid;
  v_price integer := 0;
  v_task_enum public.maid_task;
  v_task_price integer;
  v_surge integer := 0;
  v_is_manual boolean := (NEW.assignment_method = 'manual');
  v_completed integer := 0;
  v_tier public.dynamic_pricing_tiers;
BEGIN
  SELECT p.flat_id, p.community, p.community_id
  INTO v_flat_id, v_community, v_community_id
  FROM public.profiles p
  WHERE p.id = NEW.user_id;

  IF COALESCE(v_community, '') = '' THEN
    v_community := NULLIF(NEW.community, '');
  END IF;

  IF v_community_id IS NULL AND v_community IS NOT NULL THEN
    SELECT c.id INTO v_community_id FROM public.communities c WHERE c.value = v_community LIMIT 1;
  END IF;

  IF NEW.service_type != 'bathroom_cleaning' THEN
    IF v_flat_id IS NOT NULL THEN
      SELECT f.flat_size INTO v_flat_size FROM public.flats f WHERE f.id = v_flat_id;
      IF v_flat_size IS NULL THEN v_flat_size := NEW.flat_size; END IF;
    ELSIF v_is_manual THEN
      v_flat_size := NEW.flat_size;
    ELSE
      RAISE EXCEPTION 'Please complete your flat details before booking.';
    END IF;

    IF v_flat_size IS NULL THEN
      RAISE EXCEPTION 'Flat size not configured. Please contact support.';
    END IF;

    NEW.flat_size := v_flat_size;
  END IF;

  IF NEW.service_type = 'bathroom_cleaning' THEN IF NEW.payment_status='paid' AND COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'role',NULLIF(current_setting('role',true),'none'))='service_role' THEN IF NEW.bathroom_count IS NULL OR NEW.bathroom_count<1 OR NEW.bathroom_count>4 OR NEW.base_price_inr IS NULL OR NEW.base_price_inr<=0 OR NEW.loyalty_surge_amount IS NULL OR NEW.loyalty_surge_amount<0 OR (NEW.has_glass_partition=true AND (NEW.glass_partition_fee IS NULL OR NEW.glass_partition_fee<0 OR NEW.glass_partition_fee>NEW.base_price_inr)) OR (COALESCE(NEW.has_glass_partition,false)=false AND COALESCE(NEW.glass_partition_fee,0)<>0) OR NEW.price_inr IS NULL OR NEW.price_inr<=0 OR abs(NEW.price_inr-(NEW.base_price_inr+NEW.loyalty_surge_amount+COALESCE(NEW.surcharge_amount,0)))>0.005 THEN RAISE EXCEPTION 'BATHROOM_PAID_QUOTE_INVALID'; END IF; NEW.loyalty_surcharge_inr:=NEW.loyalty_surge_amount; NEW.slot_surge_amount:=COALESCE(NEW.surcharge_amount,0); RETURN NEW; END IF;
    SELECT bps.unit_price_inr INTO v_price FROM public.bathroom_pricing_settings bps WHERE bps.community = COALESCE(v_community, '');
    IF v_price IS NULL THEN
      SELECT bps.unit_price_inr INTO v_price FROM public.bathroom_pricing_settings bps WHERE bps.community = '';
    END IF;
    v_price := COALESCE(v_price, 250) * GREATEST(COALESCE(NEW.bathroom_count, 1), 1);

    IF COALESCE(NEW.has_glass_partition, false) THEN
      NEW.glass_partition_fee := 30 * GREATEST(COALESCE(NEW.bathroom_count, 1), 1);
    ELSE
      NEW.glass_partition_fee := 0;
    END IF;
    v_price := v_price + COALESCE(NEW.glass_partition_fee, 0);


  ELSIF NEW.service_type = 'maid' THEN
    DECLARE
      selected_count integer;
      task_name text;
      task_amount numeric;
      intensity_amount numeric := 0;
      base_amount numeric := 0;
      slot_amount numeric := 0;
      chosen_slot time;
      admin_count integer;
      tier_count integer;
      chosen_tier public.dynamic_pricing_tiers;
      rows_count integer;
      caller_role text := COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'role',NULLIF(current_setting('role',true),'none'));
    BEGIN
      IF NEW.payment_status='paid' AND caller_role='service_role' THEN
        IF NEW.base_price_inr IS NULL OR NEW.base_price_inr<=0 OR NEW.loyalty_surge_amount IS NULL OR NEW.loyalty_surge_amount<0
           OR NEW.price_inr IS NULL OR NEW.price_inr<=0
           OR abs(NEW.price_inr-(NEW.base_price_inr+NEW.loyalty_surge_amount+COALESCE(NEW.surcharge_amount,0)))>0.005 THEN
          RAISE EXCEPTION 'MAID_PAID_QUOTE_INVALID';
        END IF;
        NEW.slot_surge_amount:=COALESCE(NEW.surcharge_amount,0);
        RETURN NEW;
      END IF;
      IF NEW.maid_tasks IS NULL OR cardinality(NEW.maid_tasks) < 1 OR cardinality(NEW.maid_tasks)>2 THEN
        RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: invalid services';
      END IF;
      SELECT count(DISTINCT x)::integer INTO selected_count FROM unnest(NEW.maid_tasks) x;
      IF selected_count<>cardinality(NEW.maid_tasks) THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: duplicate services'; END IF;
      FOREACH v_task_enum IN ARRAY NEW.maid_tasks LOOP
        task_name := v_task_enum::text;
        IF task_name NOT IN ('floor_cleaning','dish_washing') THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: unknown task'; END IF;
        SELECT count(*),min(m.price_inr) INTO rows_count,task_amount FROM public.maid_pricing_tasks m
          WHERE m.task=v_task_enum AND m.flat_size=v_flat_size AND m.active AND m.community=v_community;
        IF rows_count=0 THEN
          SELECT count(*),min(m.price_inr) INTO rows_count,task_amount FROM public.maid_pricing_tasks m
            WHERE m.task=v_task_enum AND m.flat_size=v_flat_size AND m.active AND (m.community IS NULL OR m.community='');
        END IF;
        IF rows_count<>1 OR task_amount IS NULL OR task_amount<0 THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: task price'; END IF;
        base_amount := base_amount+task_amount;
      END LOOP;
      IF 'dish_washing'=ANY(NEW.maid_tasks::text[]) THEN
        IF NEW.dish_intensity IS NULL OR NEW.dish_intensity NOT IN ('light','medium','heavy') THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: workload'; END IF;
        SELECT count(*),min(d.extra_inr) INTO rows_count,intensity_amount FROM public.dish_intensity_pricing d
          WHERE d.intensity=NEW.dish_intensity AND d.community=v_community;
        IF rows_count=0 THEN
          SELECT count(*),min(d.extra_inr) INTO rows_count,intensity_amount FROM public.dish_intensity_pricing d
            WHERE d.intensity=NEW.dish_intensity AND (d.community IS NULL OR d.community='');
        END IF;
        IF rows_count<>1 OR intensity_amount IS NULL OR intensity_amount<0 THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: workload price'; END IF;
      ELSE
        NEW.dish_intensity := NULL;
        intensity_amount := 0;
      END IF;
      NEW.dish_intensity_extra_inr := intensity_amount;
      base_amount := base_amount+intensity_amount;
      IF v_community_id IS NULL THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: community'; END IF;
      IF NEW.booking_type='scheduled' THEN
        IF NEW.scheduled_time IS NULL OR extract(minute FROM NEW.scheduled_time) NOT IN (0,30) OR extract(second FROM NEW.scheduled_time)<>0 THEN
          RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: scheduled slot';
        END IF;
        chosen_slot := NEW.scheduled_time;
      ELSIF NEW.booking_type='instant' THEN
        chosen_slot := (date_trunc('hour',now() AT TIME ZONE 'Asia/Kolkata')+
          (floor(extract(minute FROM now() AT TIME ZONE 'Asia/Kolkata')/30)*30)*interval '1 minute')::time;
      ELSE RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: booking type';
      END IF;
      SELECT count(*),min(s.surge_amount) INTO rows_count,slot_amount FROM public.slot_surge_pricing s
        WHERE s.community_id=v_community_id AND s.service_key='maid' AND s.slot_time=chosen_slot AND s.is_active;
      IF rows_count>1 OR (rows_count=1 AND slot_amount IS NULL) THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: slot price'; END IF;
      IF rows_count=0 THEN slot_amount:=0; chosen_slot:=NULL; END IF;
      IF NOT EXISTS(SELECT 1 FROM public.ops_settings WHERE key='dynamic_pricing_launch_date' AND NULLIF(value,'') IS NOT NULL) THEN
        RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: launch date';
      END IF;
      admin_count := public.get_user_post_launch_completed_count(NEW.user_id);
      SELECT count(*) INTO tier_count FROM public.dynamic_pricing_tiers t WHERE t.is_active
        AND admin_count>=t.min_completed AND (t.max_completed IS NULL OR admin_count<=t.max_completed);
      IF tier_count<>1 THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: tier'; END IF;
      SELECT * INTO chosen_tier FROM public.dynamic_pricing_tiers t WHERE t.is_active
        AND admin_count>=t.min_completed AND (t.max_completed IS NULL OR admin_count<=t.max_completed);
      IF chosen_tier.surcharge_inr IS NULL OR chosen_tier.surcharge_inr<0 THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: loyalty'; END IF;
      NEW.base_price_inr:=base_amount;
      NEW.loyalty_surge_amount:=chosen_tier.surcharge_inr;
      NEW.loyalty_surcharge_inr:=chosen_tier.surcharge_inr;
      NEW.loyalty_tier_id:=chosen_tier.id;
      NEW.completed_count_at_booking:=admin_count;
      NEW.surcharge_amount:=slot_amount;
      NEW.slot_surge_amount:=slot_amount;
      NEW.slot_surge_time:=chosen_slot;
      NEW.surcharge_reason:=CASE WHEN slot_amount<0 THEN 'off_peak_discount' WHEN slot_amount>0 THEN 'slot_surge' ELSE NULL END;
      NEW.price_inr:=base_amount+chosen_tier.surcharge_inr+slot_amount;
      IF base_amount<=0 OR NEW.price_inr<=0 THEN RAISE EXCEPTION 'MAID_PRICING_UNAVAILABLE: total'; END IF;
      RETURN NEW;
    END;
  ELSE
    SELECT pr.price_inr INTO v_price FROM public.pricing pr
      WHERE pr.service_type = NEW.service_type AND pr.flat_size = v_flat_size
        AND pr.community = COALESCE(v_community, '') AND pr.active = true LIMIT 1;
    IF v_price IS NULL THEN
      SELECT pr.price_inr INTO v_price FROM public.pricing pr
        WHERE pr.service_type = NEW.service_type AND pr.flat_size = v_flat_size
          AND pr.community IS NULL AND pr.active = true LIMIT 1;
    END IF;
  END IF;

  -- Slot surge
  IF NEW.booking_type = 'scheduled' AND NEW.scheduled_time IS NOT NULL AND v_community_id IS NOT NULL THEN
    SELECT ssp.surge_amount INTO v_surge FROM public.slot_surge_pricing ssp
      WHERE ssp.community_id = v_community_id AND ssp.service_key = NEW.service_type
        AND ssp.slot_time = NEW.scheduled_time AND ssp.is_active = true LIMIT 1;
  END IF;

  NEW.slot_surge_amount := COALESCE(v_surge, 0);
  NEW.slot_surge_time := CASE WHEN COALESCE(v_surge, 0) > 0 THEN NEW.scheduled_time ELSE NULL END;
  NEW.surcharge_amount := NEW.slot_surge_amount;
  NEW.surcharge_reason := CASE WHEN NEW.slot_surge_amount > 0 THEN 'slot_surge' ELSE NULL END;

  v_price := COALESCE(v_price, 0) + NEW.slot_surge_amount;

  -- Dynamic loyalty pricing (INSERT only via trigger definition). Locked at creation.
  v_completed := public.get_user_post_launch_completed_count(NEW.user_id);
  v_tier := public.get_loyalty_tier_for_count(v_completed);

  NEW.completed_count_at_booking := v_completed;
  IF v_tier.id IS NOT NULL THEN
    NEW.loyalty_tier_id := v_tier.id;
    NEW.loyalty_surcharge_inr := COALESCE(v_tier.surcharge_inr, 0);
  ELSE
    NEW.loyalty_tier_id := NULL;
    NEW.loyalty_surcharge_inr := 0;
  END IF;

  v_price := v_price + COALESCE(NEW.loyalty_surcharge_inr, 0);
  NEW.price_inr := v_price;

  RETURN NEW;
END;
$function$;
