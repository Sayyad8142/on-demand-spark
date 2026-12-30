import { useEffect, useState } from "react";
import { Check, AlertCircle, LockKeyhole, Eye, EyeOff, Copy } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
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

export function BankFields({ values, onChange, review, error, signup = false, onDirectory, disabled = false, minimal = false, showBankName = false }: {
  values: BankFormValues; onChange: (key: BankFormKey, value: string) => void;
  review: readonly PassbookKey[]; error: string | null; signup?: boolean; onDirectory: (entry: IfscEntry) => void; disabled?: boolean; minimal?: boolean; showBankName?: boolean;
}) {
  const [visible, setVisible] = useState({ account: true, confirmation: true });
  const [touched, setTouched] = useState<Partial<Record<BankFormKey, boolean>>>({});
  // Only the public branch code leaves the device. Stale replies and manual edits are ignored by the parent.
  useEffect(() => {
    if (values.bankName && values.branch) return;
    const controller = new AbortController();
    void lookupIfsc(values.ifsc, controller.signal).then(entry => { if (entry && !controller.signal.aborted) onDirectory(entry); });
    return () => controller.abort();
  }, [values.ifsc, values.bankName, values.branch, onDirectory]);
  const ids = signup ? signupIds : bankIds;
  const validAccount = /^\d{9,18}$/.test(values.account);
  const matched = validAccount && values.account === values.confirmation;
  const mismatch = !!values.confirmation && values.confirmation !== values.account;
  const invalidIfsc = (!!values.ifsc || touched.ifsc) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(values.ifsc);
  return <div className="min-w-0 space-y-3">
    {(Object.keys(labels) as BankFormKey[]).filter(key => !minimal || !["bankName", "branch"].includes(key) || (key === "bankName" && (bankErrorField(error) === "bankName" || showBankName && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(values.ifsc)))).map(key => {
      const id = ids[key];
      const fieldError = key === "confirmation" && mismatch ? "Account numbers do not match." :
        key === "ifsc" && invalidIfsc ? "Please enter a valid IFSC code." :
        key === "account" && (!!values.account || touched.account) && !validAccount ? "Account number must be 9–18 digits" :
        bankErrorField(error) === key ? error :
        touched[key] && !values[key].trim() && key !== "branch" ? displayText("Required") : null;
      const uncertain = review.includes(key as PassbookKey);
      const numeric = key === "account" || key === "confirmation";
      const invalid = !!fieldError || (key === "account" && mismatch);
      return <div key={key} className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <Label htmlFor={id} className="text-sm font-medium text-foreground">{displayText((signup ? signupLabels : labels)[key])}</Label>
          {key === "confirmation" && <Button type="button" variant="ghost" disabled={!validAccount || disabled} className="min-h-12 gap-1 px-1 text-xs text-primary" onClick={() => onChange("confirmation", values.account)}><Copy className="h-3 w-3" aria-hidden />{displayText("Copy from above")}</Button>}
          {uncertain && <span id={`${id}-review`} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><AlertCircle aria-hidden className="h-3 w-3 text-warning" />{displayText(values[key] ? "Please verify" : "Not detected. Please enter manually.")}</span>}
        </div>
        <div className="relative">
          <Input id={id} disabled={disabled} data-scan-review={uncertain || undefined} type={numeric && !visible[key] ? "password" : "text"}
            className={`h-12 min-w-0 rounded-[14px] bg-background px-3 text-base shadow-none scroll-mt-24 ${numeric ? "pr-12" : ""} ${key === "ifsc" ? "uppercase" : ""} ${invalid ? "border-destructive focus-visible:ring-destructive" : "border-border/70"}`}
            value={values[key]} inputMode={numeric ? "numeric" : "text"} pattern={numeric ? "[0-9]*" : undefined}
            maxLength={numeric ? 36 : key === "ifsc" ? 11 : key === "bankName" ? 60 : 100} autoComplete="off" spellCheck={false}
            aria-invalid={invalid} aria-describedby={[fieldError ? `${id}-error` : "", uncertain ? `${id}-review` : "", key === "confirmation" && matched ? `${id}-match` : ""].filter(Boolean).join(" ") || undefined}
            onBlur={() => setTouched(prev => ({ ...prev, [key]: true }))}
            onChange={e => onChange(key, numeric ? e.target.value.replace(/\s/g, "") : key === "ifsc" ? e.target.value.toUpperCase().replace(/\s/g, "") : e.target.value)} />
          {numeric && <button type="button" disabled={disabled} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground" aria-label={displayText(visible[key] ? "Hide account number" : "Show account number")} onClick={() => setVisible(prev => ({ ...prev, [key]: !prev[key] }))}>{visible[key] ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}</button>}
        </div>
        {fieldError && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{displayText(fieldError)}</p>}
        {key === "confirmation" && matched && <p id={`${id}-match`} role="status" className="flex items-center gap-1 text-xs text-success"><Check aria-hidden className="h-3.5 w-3.5" />{displayText("Account numbers match.")}</p>}
      </div>;
    })}
  </div>;
}

export function BankSecurityNote() {
  return <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><LockKeyhole aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />{displayText("Your document stays on your device. Matching numbers do not verify account ownership.")}</p>;
}
