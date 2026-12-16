import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface Flat {
  id: string;
  building_id: string | null;
  community_id: string;
  flat_no: string;
  display_name?: string | null;
}

/**
 * @param communityScopedOnly true for PHF-code apartments AND villa communities:
 *        units live directly under the community with building_id IS NULL.
 */
export function useFlats(
  buildingId: string | null,
  communityId: string | null,
  communityScopedOnly: boolean = false
) {
  const enabled = !!communityId && (communityScopedOnly || !!buildingId);
  const query = useQuery({
    queryKey: ['address_flats', communityId, communityScopedOnly ? null : buildingId, communityScopedOnly],
    enabled,
    retry: 1,
    queryFn: async ({ signal }): Promise<Flat[]> => {
      if (!communityId || (!communityScopedOnly && !buildingId)) return [];
      // Cast only until Stage A is deployed and generated database types refresh.
      const { data, error } = await (supabase as any)
        .rpc('get_community_flats', {
          _community_id: communityId,
          _building_id: communityScopedOnly ? null : buildingId,
        })
        .abortSignal(signal);
      if (error || !Array.isArray(data)) throw new Error('Failed to load flats');
      return data as Flat[];
    },
  });
  return {
    flats: enabled && !query.isError ? query.data ?? [] : [],
    loading: enabled && query.isLoading,
    error: query.isError ? 'Failed to load flats' : null,
    refresh: query.refetch,
  };
}
