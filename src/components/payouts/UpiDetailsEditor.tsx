import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usePayoutOnboardingConfig } from '@/hooks/usePayoutOnboardingConfig';
import { Button } from '@/components/ui/button';
import { UpiRegistrationFields } from './UpiRegistrationFields';
import { displayText, useWorkerLanguage } from '@/i18n/display';
import { saveOwnPayoutUpi, UPI_COLLECTION_UNAVAILABLE, UPI_INVALID } from '@/lib/upiOnboarding';
import { refreshPayoutReads } from '@/lib/payoutRefresh';

/** Retry only the UPI writer, never registration, bank submission or a payment. */
export function UpiDetailsEditor({ accountId }: { accountId: string }) {
  useWorkerLanguage();
  const [value, setValue] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const config = usePayoutOnboardingConfig(accountId);
  const client = useQueryClient();
  useEffect(() => { setValue(''); setMessage(null); }, [accountId]);
  const mutation = useMutation({ mutationFn: (upi: string) => saveOwnPayoutUpi(upi, accountId), onSuccess: async result => {
    if (!result.confirmed && result.reason === 'identity_changed') { setValue(''); setMessage(null); return; }
    if (result.confirmed) { setValue(''); setMessage('UPI ID saved. This is not provider verification. UPI payouts are temporarily unavailable.'); await refreshPayoutReads(client); }
    else setMessage(result.reason === 'invalid_upi_id' ? UPI_INVALID : result.reason === 'upi_collection_disabled' ? UPI_COLLECTION_UNAVAILABLE : result.reason === 'upi_destination_in_use' ? 'This UPI destination cannot be changed right now. Please contact Didi Now.' : 'UPI ID was not confirmed. Please try saving it again.');
  } });
  return <section className="space-y-2" aria-label={displayText('UPI registration')}>
    <UpiRegistrationFields value={value} onChange={v => { setValue(v); setMessage(null); }} permitted={config.data?.collect_worker_upi === true} disabled={mutation.isPending} id="payment-upi" />
    <Button variant="outline" className="w-full min-h-11" disabled={!value.trim() || config.data?.collect_worker_upi !== true || mutation.isPending} onClick={() => mutation.mutate(value)}>{displayText('Save UPI ID')}</Button>
    {message && <p role="status" className="text-sm">{displayText(message)}</p>}
  </section>;
}