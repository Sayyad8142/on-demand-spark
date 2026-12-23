/** Retired cloud-extraction helpers. Use the reviewed, on-device passbook scanner instead. */
export interface ExtractedBankDetails {
  account_holder_name?: string | null;
  bank_account_number?: string | null;
  ifsc_code?: string | null;
  bank_name?: string | null;
  confidence?: number | null;
}

export async function extractBankDetailsFromPassbook(_passbookPath: string, _workerId?: string | null): Promise<ExtractedBankDetails | null> {
  throw new Error("legacy_workflow_retired");
}
export async function extractBankDetailsFromFile(_file: File): Promise<ExtractedBankDetails | null> {
  throw new Error("legacy_workflow_retired");
}
