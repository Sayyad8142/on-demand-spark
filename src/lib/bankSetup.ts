/**
 * Bank-only payout-setup status used by the onboarding checklist.
 * It is a display reminder only and never decides work readiness.
 */
export interface BankSetupStatus {
  hasBankDetails: boolean;
  isComplete: boolean;
}

export function getBankSetupStatus(worker: any): BankSetupStatus {
  const hasBankDetails = !!(
    worker?.account_holder_name &&
    worker?.bank_account_number &&
    worker?.ifsc_code
  );
  return { hasBankDetails, isComplete: hasBankDetails };
}
