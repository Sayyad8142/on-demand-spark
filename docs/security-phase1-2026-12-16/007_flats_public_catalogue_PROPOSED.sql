-- PROPOSED STAGE A ONLY — NOT DEPLOYED.
-- Adds the minimal public picker reader without changing any existing table access.
-- Installed User Apps keep working while the Firebase-verified own-size endpoint
-- and updated User App readers are released and verified.
BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.flats') IS NULL OR to_regclass('public.communities') IS NULL THEN
    RAISE EXCEPTION 'FLATS_CONTRACT_MISSING';
  END IF;
  IF to_regprocedure('public.get_community_flats(uuid,uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'FLAT_READER_ALREADY_EXISTS';
  END IF;
END
$guard$;

CREATE FUNCTION public.get_community_flats(_community_id uuid, _building_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid, building_id uuid, community_id uuid, flat_no text, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT f.id, f.building_id, f.community_id, f.flat_no, f.display_name
  FROM public.flats f
  JOIN public.communities c ON c.id = f.community_id
  WHERE c.is_active = true
    AND f.community_id = _community_id
    AND ((_building_id IS NULL AND f.building_id IS NULL) OR f.building_id = _building_id)
  ORDER BY f.flat_no;
$$;

REVOKE ALL ON FUNCTION public.get_community_flats(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_community_flats(uuid,uuid) TO anon, authenticated, service_role;

COMMIT;
