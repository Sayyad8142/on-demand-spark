import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EMERGENCY_CONFIRMATION, MIN_OVERRIDE_REASON_LENGTH } from "@/lib/adminCompletionPolicy";

interface Props {
  reason: string;
  confirmation: string;
  onReasonChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
  disabled?: boolean;
}

/** Mandatory reason + typed confirmation for completing a booking without End OTP. */
export default function EmergencyOverrideFields({ reason, confirmation, onReasonChange, onConfirmationChange, disabled }: Props) {
  return (
    <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-left">
      <p className="text-sm font-medium text-destructive">Emergency override — completes without End OTP</p>
      <p className="text-xs text-muted-foreground">
        Your Admin account, the time, the booking's current status and this reason are recorded permanently.
        The booking is shown as an Admin override, not as a Worker OTP completion. Start OTP records and the
        start time are left unchanged.
      </p>
      <div className="space-y-1">
        <Label htmlFor="override-reason">Reason (required)</Label>
        <Textarea
          id="override-reason"
          value={reason}
          disabled={disabled}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="What happened and why OTP completion is not possible…"
          className="min-h-[80px]"
        />
        <p className="text-xs text-muted-foreground">At least {MIN_OVERRIDE_REASON_LENGTH} characters.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="override-confirmation">Type {EMERGENCY_CONFIRMATION} to confirm</Label>
        <Input
          id="override-confirmation"
          value={confirmation}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) => onConfirmationChange(e.target.value)}
          placeholder={EMERGENCY_CONFIRMATION}
        />
      </div>
    </div>
  );
}
