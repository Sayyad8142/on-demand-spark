import { supabase } from "@/integrations/supabase/client";

/** Full inventory remains available through the authenticated Admin base-table policy. */
export const adminFlats = () => supabase.from("flats");
