import type {BankDetails} from './bankSelfService';
import type {BulkpeView} from './bulkpeWorker';

/** Ownership and payment are separate; payout readiness never verifies a bank. */
export function bankVerificationDisplay(bank:BankDetails,view:BulkpeView|null){
 const paymentFailed=view?.payment_status==='not_confirmed'||(typeof view?.credit_amount==='number'&&view.credit_amount!==1);
 const failed=paymentFailed||view?.state==='verification_failed'||bank.status==='failed';
 const verified=!failed&&bank.ownershipVerified===true;
 return {
  state:failed?'failed':verified?'verified':'pending',
  label:failed?'Verification Failed':verified?'Bank Verified':'Verification Pending',
  message:failed?'Payment or verification was not confirmed. Do not pay again.':verified?'Your bank account ownership is confirmed.':'Your bank account is not verified yet.',
  payment:view?.payment_status==='success'&&!paymentFailed?'Payment confirmed.':paymentFailed?'Payment not confirmed.':'',
 } as const;
}