import { useEffect } from "react";
import { Check, AlertCircle, LockKeyhole } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayText } from "@/i18n/display";
import { bankErrorField } from "@/lib/bankValidation";
import type { BankFormKey, BankFormValues } from "@/lib/bankFormScan";
import type { PassbookKey } from "@/lib/passbookConfidence";
import { lookupIfsc, type IfscEntry } from "@/lib/passbookDirectory";

const signupIds = { holder: "signup-acct-name", account: "signup-acct-no", confirmation: "signup-acct-no-confirm", ifsc: "signup-ifsc", bankName: "signup-bank-name", branch: "signup-bank-branch" };
const bankIds = { holder: "bank-holder", account: "bank-account", confirmation: "bank-confirm", ifsc: "bank-ifsc", bankName: "bank-name", branch: "bank-branch" };
const labels = { holder: "Account holder name", account: "Bank account number", confirmation: "Confirm account number", ifsc: "IFSC code", bankName: "Bank name", branch: "Branch name" };
const signupLabels = { ...labels, holder: "Account Holder Name", account: "Account Number", confirmation: "Confirm Account Number", ifsc: "IFSC Code", bankName: "Bank Name" };

export function focusBankError(error: string, signup = false) {
  const key = bankErrorField(error);
  const element = key && document.getElementById((signup ? signupIds : bankIds)[key]);
  if (element) { element.focus({ preventScroll: true }); element.scrollIntoView?.({ block: "center", behavior: "auto" }); }
}

export function BankFields({ values, onChange, review, error, signup = false, onDirectory }: {
  values: BankFormValues; onChange: (key: BankFormKey, value: string) => void;
  review: readonly PassbookKey[]; error: string | null; signup?: boolean; onDirectory: (entry: IfscEntry) => void;
}) {
  // Only a public branch code leaves the device. Abort stale responses; manual edits win in the parent.
  useEffect(() => {
    if (values.bankName && values.branch) return;
    const controller = new AbortController();
    void lookupIfsc(values.ifsc, controller.signal).then(entry => { if (entry && !controller.signal.aborted) onDirectory(entry); });
    return () => controller.abort();
  }, [values.ifsc, values.bankName, values.branch, onDirectory]);
  const ids = signup ? signupIds : bankIds;
  const matched = /^\d{9,18}$/.test(values.account) && values.account === values.confirmation;
  const mismatch = !!values.confirmation && values.confirmation !== values.account;
  return <div className="min-w-0 space-y-4">
    {(Object.keys(labels) as BankFormKey[]).map(key => {
      const id = ids[key];
      const fieldError = bankErrorField(error) === key ? error : key === "confirmation" && mismatch ? "Account numbers do not match" : null;
      const uncertain = review.includes(key as PassbookKey);
      const numeric = key === "account" || key === "confirmation";
      return <div key={key} className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <Label htmlFor={id} className="text-sm font-medium text-foreground">{displayText((signup ? signupLabels : labels)[key])}</Label>
          {uncertain && <span id={`${id}-review`} className="inline-flex items-center gap-1 text-xs text-muted-foreground"><AlertCircle aria-hidden="true" className="h-3.5 w-3.5 text-warning" />{displayText(values[key] ? "Please verify" : "Not detected. Please enter manually.")}</span>}
        </div>
        <Input id={id} data-scan-review={uncertain || undefined} className={`h-12 min-w-0 rounded-xl border-border/70 bg-muted/25 px-3.5 text-base shadow-none scroll-mt-24 ${key === "ifsc" ? "uppercase" : ""}`}
          value={values[key]} inputMode={numeric ? "numeric" : "text"} pattern={numeric ? "[0-9]*" : undefined}
          maxLength={numeric ? 18 : key === "ifsc" ? 11 : key === "bankName" ? 60 : 100} autoComplete="off" spellCheck={false}
          aria-invalid={!!fieldError} aria-describedby={[fieldError ? `${id}-error` : "", uncertain ? `${id}-review` : "", key === "confirmation" && matched ? `${id}-match` : ""].filter(Boolean).join(" ") || undefined}
          onPaste={key === "confirmation" ? e => e.preventDefault() : undefined}
          onChange={e => onChange(key, numeric ? e.target.value.replace(/\D/g, "") : key === "ifsc" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value)} />
        {fieldError && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{displayText(fieldError)}</p>}
        {key === "confirmation" && matched && <p id={`${id}-match`} className="flex items-center gap-1 text-xs text-foreground"><Check aria-hidden="true" className="h-3.5 w-3.5 text-success" />{displayText("Account numbers match")}</p>}
        {key === "branch" && <p className="text-xs leading-relaxed text-muted-foreground">{displayText("For your review only; not submitted to the bank.")}</p>}
      </div>;
    })}
  </div>;
}

export function BankSecurityNote() {
  return <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground"><LockKeyhole aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />{displayText("Your document stays on your device. Matching numbers do not verify account ownership.")}</p>;
}