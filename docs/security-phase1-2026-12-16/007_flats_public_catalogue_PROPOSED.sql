-- PROPOSED ONLY — NOT DEPLOYED.
-- Requires the User App flat selectors and own-flat-size reader to use these RPCs first.
-- Deploying the base-table restrictions before that migration would break installed User Apps.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_community_flats(_community_id uuid, _building_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid, building_id uuid, community_id uuid, flat_no text, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT f.id, f.building_id, f.community_id, f.flat_no, f.display_name
  FROM public.flats f
  WHERE f.community_id = _community_id
    AND ((_building_id IS NULL AND f.building_id IS NULL) OR f.building_id = _building_id)
  ORDER BY f.flat_no;
$$;
REVOKE ALL ON FUNCTION public.get_community_flats(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_community_flats(uuid,uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_my_flat_size()
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_size text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT f.flat_size INTO v_size
  FROM public.profiles p
  JOIN public.flats f ON f.id = p.flat_id
  WHERE p.id = auth.uid();
  RETURN v_size;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_flat_size() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_flat_size() TO authenticated, service_role;

DROP POLICY IF EXISTS "Public read flats" ON public.flats;
DROP POLICY IF EXISTS "public_read_flats" ON public.flats;
DROP POLICY IF EXISTS "admin_manage_flats" ON public.flats;
CREATE POLICY "admin_manage_flats" ON public.flats
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
REVOKE ALL ON TABLE public.flats FROM PUBLIC, anon;

COMMIT;
