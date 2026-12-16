import { hasRequiredPassbookFields, type PassbookFields } from "./passbookText";

export const PASSBOOK_KEYS = ["holder", "account", "ifsc", "bankName", "branch"] as const;
export type PassbookKey = typeof PASSBOOK_KEYS[number];
export interface ScanReading { fields: PassbookFields; scores: Partial<Record<PassbookKey, number>> }

/** Repetition is not independent evidence. Numeric disagreement always fails closed. */
export function assessScanReadings(readings: ScanReading[], refinedHolder?: ScanReading): PassbookFields {
  const out: PassbookFields = { holder: "", account: "", ifsc: "", bankName: "", confidence: {} };
  for (const key of PASSBOOK_KEYS) {
    const found = readings.filter(r => r.fields[key]);
    const values = new Set(found.map(r => r.fields[key]!.trim().toUpperCase()));
    const refined = key === "holder" && refinedHolder?.fields.holder ? refinedHolder : undefined;
    if (refined) values.add(refined.fields.holder.trim().toUpperCase());
    const chosen = refined || (values.size === 1 ? found[0] : undefined);
    if (chosen) out[key] = chosen.fields[key];
    // The weakest observed reading wins, never the number of votes or highest score.
    const score = refined ? refined.scores[key] ?? 0 : Math.min(...found.map(r => r.scores[key] ?? 0));
    out.confidence![key] = chosen && values.size <= 1 && score >= (key === "holder" ? 95 : 85) ? "high" : "review";
  }
  return out;
}

export function fieldsNeedingReview(fields: PassbookFields): PassbookKey[] {
  return PASSBOOK_KEYS.filter(key => !fields[key] || fields.confidence?.[key] === "review");
}
export const isCompleteScan = (fields: PassbookFields) => hasRequiredPassbookFields(fields)
  && (["holder", "account", "ifsc", "bankName"] as const).every(key => fields.confidence?.[key] !== "review");