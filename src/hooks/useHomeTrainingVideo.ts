import { useCallback, useEffect, useRef, useState } from "react";
import { startReadLoop } from "@/lib/readLoop";
import { boundedRead } from "@/lib/requestTimeout";
import { supabase } from "@/integrations/supabase/client";
import {
  TRAINING_VIDEO_CLIENT_ENABLED,
  TRAINING_VIDEO_REFRESH_MS,
  TRAINING_VIDEO_TABLE,
  parseTrainingVideoRow,
  type TrainingVideoConfig,
} from "@/lib/trainingVideo";

/** Read-only: fetches the published training video config. Any error → null (hidden). */
export function useHomeTrainingVideo(active: boolean) {
  const [config, setConfig] = useState<TrainingVideoConfig | null>(null);
  const [foreground, setForeground] = useState(
    typeof document === "undefined" ? true : document.visibilityState !== "hidden",
  );

  // Resume fires more than one "app is visible" signal: one read answers them all.
  const busy = useRef(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!TRAINING_VIDEO_CLIENT_ENABLED) { setConfig(null); return; }
    if (busy.current) return;
    busy.current = true;
    try {
      const { data, error } = await supabase
        .from(TRAINING_VIDEO_TABLE)
        .select("enabled, youtube_video_id")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (signal?.aborted) return;
      const next = error ? null : parseTrainingVideoRow(data);
      setConfig((prev) => (prev?.videoId === next?.videoId && prev?.format === next?.format && !!prev === !!next ? prev : next));
    } catch {
      if (!signal?.aborted) setConfig(null);
      return false;
    } finally { busy.current = false; }
  }, []);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    const stop = startReadLoop({
      read: signal => boundedRead(inner => load(inner), signal), intervalMs: TRAINING_VIDEO_REFRESH_MS, maxFailures: 3,
      foregroundChanged: value => { if (!disposed) setForeground(value); },
    });
    return () => { disposed = true; stop(); };
  }, [active, load]);

  return { config, foreground };
}
