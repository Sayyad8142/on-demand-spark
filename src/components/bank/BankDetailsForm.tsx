import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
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

export type BankFormDraft = { values: BankFormValues; edited: BankManualEdits; review: PassbookKey[] };

/** Values live only in this component's state; never stored or logged. */
export function BankDetailsForm({ onSubmitted, onBankChanged, initialBank, onCancel, submitBank = submitMyBankDetails, setupMode, draftRef, scanDocument, onBusyChange, onScanDetected }: { onSubmitted: (bank: BankDetails | null) => void; onBankChanged?: (bank: BankDetails) => void; initialBank?: BankDetails; onCancel?: () => void; submitBank?: typeof submitMyBankDetails; setupMode?: "scan"|"manual"; draftRef?: MutableRefObject<BankFormDraft | null>; scanDocument?: typeof import("@/lib/passbookScan").scanPassbook; onBusyChange?: (busy:boolean)=>void; onScanDetected?:()=>void }) {
  useWorkerLanguage();
  const [values, setValues] = useState<BankFormValues>(draftRef?.current?.values ?? { holder: initialBank?.accountHolderName ?? "", account: "", confirmation: "", ifsc: initialBank?.ifsc ?? "", bankName: initialBank?.bankName ?? "", branch: "" });
  const current = useRef(values); current.current = values;
  const edited = useRef<BankManualEdits>(draftRef?.current?.edited ?? {});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  useEffect(()=>{onBusyChange?.(saving || scanning);return()=>onBusyChange?.(false);},[saving,scanning,onBusyChange]);
  const [review, setReview] = useState<PassbookKey[]>(draftRef?.current?.review ?? []);

  const errorNotice = useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(error) errorNotice.current?.scrollIntoView?.({block:"center",behavior:"auto"});},[error]);
  const submitLock = useRef(false);
  if (draftRef) draftRef.current = { values, edited: edited.current, review };

  const change = (key: BankFormKey, value: string) => {
    edited.current[key] = true;
    setValues(prev => ({ ...prev, [key]: value, ...(key === "ifsc" ? { bankName: edited.current.bankName ? prev.bankName : "", branch: edited.current.branch ? prev.branch : "" } : {}) }));
    setError(null);
  };
  const directory = useCallback((entry: IfscEntry) => {
    setValues(prev => prev.ifsc !== entry.ifsc ? prev : { ...prev, bankName: edited.current.bankName ? prev.bankName : entry.bank, branch: edited.current.branch ? prev.branch : entry.branch });
    setReview(prev => prev.filter(key => (key !== "bankName" && key !== "branch") || edited.current[key]));
  }, []);
  const applyScan = (fields: PassbookFields) => {
    onScanDetected?.();
    const next = mergeBankScan(current.current, fields, edited.current);
    setValues(next.values); setReview(prev => [...new Set([...next.review, ...prev.filter(key => edited.current[key])])]); setError(null);
    return next.values;
  };
  const submit = async () => {
    if (submitLock.current || scanning) return;
    const { branch: _branch, ...input } = values;
    const invalid = validateBankInput(input);
    if (invalid) { setError(invalid); focusBankError(invalid); return; }
    setError(null); setSaving(true); submitLock.current = true;
    try {
    const res = await submitBank(input);
    if ("error" in res) {
      setError(SUBMIT_BANK_ERRORS[res.error]);
      if (res.bank) onBankChanged?.(res.bank);
      return;
    }
    if (!setupMode) setValues(prev => ({ ...prev, account: "", confirmation: "" }));
    onSubmitted(res.bank);
    } catch { setError(SUBMIT_BANK_ERRORS.unavailable); }
    finally { setSaving(false); submitLock.current = false; }
  };
  return <form className="min-w-0 space-y-3" onSubmit={e => { e.preventDefault(); void submit(); }} data-testid="bank-form" autoComplete="off" noValidate>
    <div className="space-y-1"><h2 className="text-xl font-semibold tracking-tight">{displayText(setupMode ? "Add Bank Account" : "Receive your earnings")}</h2>{!setupMode && <p className="text-xs leading-relaxed text-muted-foreground">{displayText("Add your bank account to receive payments directly.")}</p>}</div>
    {<PassbookScanCard compact={!!setupMode} autoStart={setupMode === "scan"} onDetected={applyScan} scanner={scanDocument} onScanningChange={setScanning} disabled={saving} />}
    <BankFields minimal={!!setupMode} showBankName={!values.bankName || !!edited.current.bankName || review.includes("bankName")} values={values} onChange={change} review={review} error={error} onDirectory={directory} disabled={saving} />
    {!setupMode && <BankSecurityNote />}
    {error && !bankErrorField(error) && <p ref={errorNotice} role="alert" className="text-sm text-destructive">{displayText(error)}</p>}
    <div className="pt-1"><Button type="submit" className="mx-auto flex h-12 w-full max-w-md rounded-[14px] text-base font-semibold" disabled={saving || scanning || (setupMode ? !!validateBankInput(values) : false)} data-testid="bank-submit">
      {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{displayText("Saving...")}</> : displayText(setupMode ? "Continue" : "Save Bank Details")}
    </Button></div>
    {onCancel && <Button type="button" variant="ghost" className="h-12 w-full rounded-xl" disabled={saving || scanning} onClick={onCancel}>{displayText("Cancel")}</Button>}
  </form>;
}
