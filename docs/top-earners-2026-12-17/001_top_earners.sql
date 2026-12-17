-- STAGED ONLY. Owner approval required before installation. Additive; no writes to earnings/scoring.
BEGIN;
CREATE OR REPLACE FUNCTION public.get_my_community_earnings_board()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE v_now timestamptz := now(); v_day timestamptz; v_week timestamptz; v_month timestamptz;
        v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  -- Existing Admin board enforces exactly one session worker and assigned community membership.
  v_day := date_trunc('day', v_now AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  v_week := date_trunc('week', v_now AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  v_month := date_trunc('month', v_now AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  WITH pool AS MATERIALIZED (
    SELECT r.*, w.priority_score FROM public.get_worker_ranking_board() r
    JOIN public.workers w ON w.id = r.worker_id
  ), completed AS MATERIALIZED (
    SELECT b.id, b.worker_id, b.completed_at FROM public.bookings b
    JOIN pool p ON p.worker_id = b.worker_id
    WHERE b.status = 'completed' AND NOT coalesce(b.is_demo, false)
      AND b.completed_at >= least(v_week, v_month) AND b.completed_at <= v_now
  ), jobs AS (
    SELECT worker_id, count(*) FILTER (WHERE completed_at >= v_day) AS jobs_today
    FROM completed GROUP BY worker_id
  ), earnings AS (
    -- booking_id has a live unique constraint: one ledger earning per booking, never per payout attempt.
    SELECT b.worker_id,
      coalesce(sum(e.earning_inr) FILTER (WHERE b.completed_at >= v_day),0) AS today,
      coalesce(sum(e.earning_inr) FILTER (WHERE b.completed_at >= v_week),0) AS week,
      coalesce(sum(e.earning_inr) FILTER (WHERE b.completed_at >= v_month),0) AS month
    FROM completed b JOIN public.worker_earnings e ON e.booking_id=b.id AND e.worker_id=b.worker_id
    WHERE e.earning_inr >= 0 AND e.status IN
      ('awaiting_payout','prepared','processing','paid','failed','held','settled_offline')
    GROUP BY b.worker_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',p.worker_id,'full_name',p.full_name,'photo_url',p.photo_url,'isMe',p.is_me,
    'reviewCount',p.ratings_count,'reviewAverage',p.avg_rating,
    'level',CASE WHEN p.priority_score>=90 THEN 'Elite' WHEN p.priority_score>=75 THEN 'Pro'
      WHEN p.priority_score>=50 THEN 'Rising' ELSE 'Standard' END,
    'jobsToday',coalesce(j.jobs_today,0),'earningsToday',coalesce(e.today,0),
    'earningsWeek',coalesce(e.week,0),'earningsMonth',coalesce(e.month,0)
  ) ORDER BY p.worker_id),'[]'::jsonb) INTO v_result
  FROM pool p LEFT JOIN jobs j ON j.worker_id=p.worker_id LEFT JOIN earnings e ON e.worker_id=p.worker_id;
  RETURN jsonb_build_object('version',1,'updatedAt',v_now,'workers',v_result);
END $function$;
REVOKE ALL ON FUNCTION public.get_my_community_earnings_board() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_community_earnings_board() TO authenticated;
COMMIT;