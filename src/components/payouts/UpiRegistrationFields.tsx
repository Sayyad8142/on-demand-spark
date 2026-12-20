import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { displayText } from '@/i18n/display';
import { UPI_COLLECTION_UNAVAILABLE, UPI_INVALID, validOptionalUpi } from '@/lib/upiOnboarding';

export function UpiRegistrationFields({ value, onChange, permitted, disabled = false, id = 'signup-upi' }: { value: string; onChange: (value: string) => void; permitted: boolean; disabled?: boolean; id?: string }) {
  return <div className="space-y-2 rounded-xl border bg-card p-4">
    <Label htmlFor={id}>{displayText('UPI ID (optional)')}</Label>
    <Input id={id} value={value} onChange={e => onChange(e.target.value)} disabled={disabled || (!permitted && !value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="name@bank" aria-invalid={!validOptionalUpi(value)} />
    <p className="text-xs text-muted-foreground">{displayText(permitted ? 'You can register with only a UPI ID. Bank details are optional. Saving does not verify your UPI ID with the payment provider.' : UPI_COLLECTION_UNAVAILABLE)}</p>
    {!validOptionalUpi(value) && <p role="alert" className="text-sm text-destructive">{displayText(UPI_INVALID)}</p>}
  </div>;
}