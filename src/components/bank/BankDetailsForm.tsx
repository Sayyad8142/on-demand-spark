import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { bankErrorField, validateBankInput } from "@/lib/bankOnboarding";
import { submitMyBankDetails, SUBMIT_BANK_ERRORS, type BankDetails } from "@/lib/bankSelfService";
import { PassbookScanCard } from "./PassbookScanCard";
import { BankFields, BankSecurityNote, focusBankError } from "./BankFields";
import { mergeBankScan, type BankFormKey, type BankFormValues, type BankManualEdits } from "@/lib/bankFormScan";
import type { PassbookKey } from "@/lib/passbookConfidence";
import type { PassbookFields } from "@/lib/passbookText";
import type { IfscEntry } from "@/lib/passbookDirectory";

/** Values live only in this component's state; never stored or logged. */
export function BankDetailsForm({ onSubmitted, onBankChanged, initialBank, onCancel, submitBank = submitMyBankDetails, setupMode }: { onSubmitted: (bank: BankDetails | null) => void; onBankChanged?: (bank: BankDetails) => void; initialBank?: BankDetails; onCancel?: () => void; submitBank?: typeof submitMyBankDetails; setupMode?: "scan"|"manual" }) {
  useWorkerLanguage();
  const [values, setValues] = useState<BankFormValues>({ holder: initialBank?.accountHolderName ?? "", account: "", confirmation: "", ifsc: initialBank?.ifsc ?? "", bankName: initialBank?.bankName ?? "", branch: "" });
  const current = useRef(values); current.current = values;
  const edited = useRef<BankManualEdits>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [review, setReview] = useState<PassbookKey[]>([]);

  const change = (key: BankFormKey, value: string) => {
    edited.current[key] = true;
    setValues(prev => ({ ...prev, [key]: value, ...(key === "account" ? { confirmation: "" } : {}), ...(key === "ifsc" ? { bankName: edited.current.bankName ? prev.bankName : "", branch: edited.current.branch ? prev.branch : "" } : {}) }));
    setError(null);
  };
  const directory = useCallback((entry: IfscEntry) => {
    setValues(prev => prev.ifsc !== entry.ifsc ? prev : { ...prev, bankName: edited.current.bankName ? prev.bankName : entry.bank, branch: edited.current.branch ? prev.branch : entry.branch });
    setReview(prev => prev.filter(key => (key !== "bankName" && key !== "branch") || edited.current[key]));
  }, []);
  const applyScan = (fields: PassbookFields) => {
    const next = mergeBankScan(current.current, fields, edited.current);
    setValues(next.values); setReview(prev => [...new Set([...next.review, ...prev.filter(key => edited.current[key])])]); setError(null);
    return next.values;
  };
  const submit = async () => {
    if (saving || scanning) return;
    const { branch: _branch, ...input } = values;
    const invalid = validateBankInput(input);
    if (invalid) { setError(invalid); focusBankError(invalid); return; }
    setError(null); setSaving(true);
    const res = await submitBank(input);
    setSaving(false);
    if ("error" in res) {
      setError(SUBMIT_BANK_ERRORS[res.error]);
      if (res.bank) onBankChanged?.(res.bank);
      return;
    }
    setValues(prev => ({ ...prev, account: "", confirmation: "" })); onSubmitted(res.bank);
  };
  return <form className="min-w-0 space-y-5" onSubmit={e => { e.preventDefault(); void submit(); }} data-testid="bank-form" autoComplete="off" noValidate>
    <div className="space-y-2"><h2 className="text-2xl font-semibold tracking-tight">{displayText("Receive your earnings")}</h2><p className="text-sm leading-relaxed text-muted-foreground">{displayText("Add your bank account to receive payments directly.")}</p></div>
    {setupMode !== "manual" && <PassbookScanCard onDetected={applyScan} onScanningChange={setScanning} disabled={saving} />}
    <BankFields values={values} onChange={change} review={review} error={error} onDirectory={directory} />
    <BankSecurityNote />
    {error && !bankErrorField(error) && <p role="alert" className="text-sm text-destructive">{displayText(error)}</p>}
    <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold" disabled={saving || scanning} data-testid="bank-submit">
      {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{displayText("Saving...")}</> : displayText("Save Bank Details")}
    </Button>
    {onCancel && <Button type="button" variant="ghost" className="h-12 w-full rounded-xl" disabled={saving || scanning} onClick={onCancel}>{displayText("Cancel")}</Button>}
  </form>;
}
