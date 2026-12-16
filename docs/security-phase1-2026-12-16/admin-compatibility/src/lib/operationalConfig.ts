import { supabase } from "@/integrations/supabase/client";

export interface AdminOperationalConfig {
  bypass_worker_freshness_gate: boolean;
  enable_bank_payout_details: boolean;
  updated_at?: string;
}

const FIELDS = "bypass_worker_freshness_gate,enable_bank_payout_details,updated_at";

function parseConfig(value: AdminOperationalConfig | null): AdminOperationalConfig {
  if (!value || typeof value.bypass_worker_freshness_gate !== "boolean" ||
      typeof value.enable_bank_payout_details !== "boolean") {
    throw new Error("Operational configuration unavailable");
  }
  return value;
}

/** Authenticated Admin whole-row policy; ordinary users receive no row. */
export async function fetchAdminOperationalConfig(): Promise<AdminOperationalConfig> {
  const { data, error } = await supabase
    .from("app_config")
    .select(FIELDS)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return parseConfig(data as AdminOperationalConfig | null);
}

/** Updates only the singleton's two Admin-controlled flags; no payout logic changes. */
export async function saveAdminOperationalConfig(
  bypass: boolean,
  enableBank: boolean,
): Promise<AdminOperationalConfig> {
  const { data: row, error: lookupError } = await supabase.from("app_config")
    .select("id").order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  if (!row) throw new Error("Operational configuration unavailable");
  const { data, error } = await supabase
    .from("app_config")
    .update({
      bypass_worker_freshness_gate: bypass,
      enable_bank_payout_details: enableBank,
    })
    .eq("id", row.id)
    .select(FIELDS)
    .single();
  if (error) throw error;
  return parseConfig(data as AdminOperationalConfig | null);
}
