import { useStartupRecovery } from "@/hooks/useStartupRecovery";
import { boundedRead, LIVE_READ_RETRY, assertOnline } from "@/lib/requestTimeout";
import { captureStartupScope, assertStartupScope } from "@/lib/startupSession";
import { registerOwnWorkerSource } from "@/lib/ownWorker";
import { displayText } from "@/i18n/display";
import { isAccountRecoveryRequired, ACCOUNT_RECOVERY_MESSAGE } from "@/lib/workerLinkage";
import { buildAvailabilityRequest } from "@/lib/availabilityRequest";
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Database } from "@/integrations/supabase/types";
import { WORKER_PROFILE_COLUMNS, sanitizeWorkerUpdate, type WorkerProfile } from "@/lib/workerProfileColumns";
import { readCurrentOperationalWorkerId } from "@/lib/workerOperationalState";
import { writeStartupCache } from "@/lib/startupCache";

const PROFILE_CACHE = "worker-profile";
/** Kept off the phone's display cache: contact number and the private blocking note. */
function cacheableProfile(profile: WorkerProfile): WorkerProfile {
  return { ...profile, phone: null as unknown as WorkerProfile["phone"], blocked_reason: null };
}

type Worker = WorkerProfile;
type WorkerUpdate = Partial<Database["public"]["Tables"]["workers"]["Update"]>;


async function fetchWorkerData(userId: string, signal: AbortSignal): Promise<Worker | null> {
  assertOnline();
  const scope = captureStartupScope(userId);
  assertStartupScope(scope);
  console.log('Fetching own worker profile');

  const workerId = await readCurrentOperationalWorkerId(userId);
  assertStartupScope(scope);
  if (!workerId) { writeStartupCache(PROFILE_CACHE, userId, null); return null; }
  const { data, error } = await supabase.from('workers')
    .select(WORKER_PROFILE_COLUMNS).eq('id', workerId).eq('user_id', userId)
    .abortSignal(signal).maybeSingle();
  assertStartupScope(scope);
  if (signal.aborted) throw new Error("Profile read cancelled");
  if (!error && (!data || (data as unknown as Worker).id !== workerId)) throw new Error("Operational profile unavailable");

  if (error) throw error;
  const profile = (data ?? null) as unknown as Worker | null;

  if (profile) {
    console.log('Own worker profile loaded');
    // Reading a cached profile is not proof of foreground activity.
    // Existing authenticated heartbeat and verified-open paths own server activity times.
  } else {
    console.log('No own worker profile found');
  }

  assertStartupScope(scope);
  if (signal.aborted) throw new Error("Profile read cancelled");
  // Display cache for the next app open; a missing profile removes it.
  writeStartupCache(PROFILE_CACHE, userId, profile ? cacheableProfile(profile) : null);
  return profile;
}

export function useWorkerProfile(userId: string | undefined) {
  const queryClient = useQueryClient();
  useStartupRecovery(userId);

  const { data: worker = null, isLoading: loading, dataUpdatedAt, error } = useQuery({
    queryKey: ['worker-profile', userId],
    ...LIVE_READ_RETRY,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: ({ signal }) => {
      if (!userId) return Promise.resolve(null);
      const request = boundedRead(inner => fetchWorkerData(userId, inner), signal);
      registerOwnWorkerSource(userId, request.then((w) => w?.id));
      return request;
    },
    enabled: !!userId,
    // Persisted historical profiles cannot establish the current operational identity.
    staleTime: 2 * 60 * 1000, // Consider fresh for 2 minutes
    gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes
  });

  const refetch = useCallback(() => {
    if (userId) {
      queryClient.invalidateQueries({ queryKey: ['worker-profile', userId] });
    }
  }, [queryClient, userId]);

  // Only for a deliberate worker tap — never call from lifecycle/health code.
  const updateAvailability = useCallback(async (isAvailable: boolean) => {
    if (!userId) return;
    const { data, error } = await supabase.functions.invoke("update-availability", {
      body: buildAvailabilityRequest(isAvailable, "toggle_tap"),
    });
    if (error) throw error;
    if (!data.ok) throw new Error(data.error || 'Failed to update availability');
    refetch();
  }, [userId, refetch]);

  const updateWorker = useCallback(async (updates: WorkerUpdate) => {
    if (!worker?.id) throw new Error('Worker profile not loaded');
    // id/user_id are server-owned and are stripped from every update.
    const updatePayload = {
      ...sanitizeWorkerUpdate(updates),
      updated_at: new Date().toISOString()
    };
    const { error } = await supabase
      .from('workers')
      .update(updatePayload)
      .eq('id', worker.id);
    if (error) throw error;
    refetch();
  }, [worker, refetch]);

  return { worker, loading, error, observedAt: dataUpdatedAt > 0 ? new Date(dataUpdatedAt).toISOString() : null, updateAvailability, updateWorker, refetch };
}
