import { Button } from '@/components/ui/button';
import { Clock3, Volume2 } from 'lucide-react';
import { displayText, displayLocale, useWorkerLanguage } from '@/i18n/display';
import { guideLanguage } from '@/lib/availabilityVoice';
import { usePayoutHoldVoice } from '@/hooks/usePayoutHoldVoice';
import { UPI_HOLD_MESSAGE } from '@/lib/upiOnboarding';

export function TemporaryUpiHoldNotice({ accountId, pending, held, onUpdateBank }: { accountId: string; pending?: number; held?: number; onUpdateBank: () => void }) {
  useWorkerLanguage();
  const voice = usePayoutHoldVoice(accountId, guideLanguage(displayLocale()), true);
  return <section aria-label={displayText('Temporary payout pending')} className="rounded-xl border bg-card p-4 space-y-3" data-testid="temporary-upi-hold">
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold flex items-center gap-2"><Clock3 className="h-4 w-4 shrink-0" />{displayText('Temporary payout pending')}</h2><Button variant="ghost" size="icon" aria-label={displayText('Listen to payout guidance')} aria-pressed={voice.state !== 'idle'} onClick={voice.toggle}><Volume2 className="h-5 w-5" /></Button></div>
    <p role="status" className="text-sm">{displayText(UPI_HOLD_MESSAGE)}</p>
    {pending != null && <p className="text-sm">{displayText('Pending earnings')}: <strong>₹{pending}</strong></p>}
    {held != null && <p className="text-sm">{displayText('Held earnings')}: <strong>₹{held}</strong></p>}
    {pending != null && held != null && <p className="text-xs text-muted-foreground">{displayText("Held earnings are included in pending earnings. Do not add these amounts together.")}</p>}
    <Button variant="outline" className="w-full min-h-11 h-auto whitespace-normal" onClick={onUpdateBank}>{displayText('Update Bank Details')}</Button>
    {voice.message && <p role="status" className="text-xs text-muted-foreground">{displayText(voice.message)}</p>}
  </section>;
}