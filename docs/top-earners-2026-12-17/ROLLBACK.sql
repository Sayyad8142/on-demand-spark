-- Only after checking no clients depend on the new read. Removes no earnings data.
BEGIN;
DROP FUNCTION IF EXISTS public.get_my_community_earnings_board();
COMMIT;