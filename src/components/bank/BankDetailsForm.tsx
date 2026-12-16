import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, User, Hash, Building2, KeyRound } from "lucide-react";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { bankErrorField, validateBankInput, type BankField } from "@/lib/bankOnboarding";
import { submitMyBankDetails, SUBMIT_BANK_ERRORS, type BankDetails } from "@/lib/bankSelfService";
import { PassbookScanCard } from "./PassbookScanCard";
import { fieldsNeedingReview, type PassbookKey } from "@/lib/passbookConfidence";
import { scanToForm, type PassbookFields } from "@/lib/passbookText";

/** Values live only in this component's state; never stored or logged. */
export function BankDetailsForm({ onSubmitted, onBankChanged, initialBank, onCancel }: { onSubmitted: (bank: BankDetails | null) => void; onBankChanged?: (bank: BankDetails) => void; initialBank?: BankDetails; onCancel?: () => void }) {
  useWorkerLanguage();
  const [holder, setHolder] = useState(initialBank?.accountHolderName ?? "");
  const [account, setAccount] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [ifsc, setIfsc] = useState(initialBank?.ifsc ?? "");
  const [bankName, setBankName] = useState(initialBank?.bankName ?? "");
  const [branch, setBranch] = useState("");
  const branchEdited = useRef(false);
  const edited = useRef({ holder: false, ifsc: false, bankName: false });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [review, setReview] = useState<PassbookKey[]>([]);

  const applyScan = (fields: PassbookFields) => {
    const result = scanToForm(fields);
    setReview(fieldsNeedingReview(fields));
    // Never replace details the worker has already typed while recognition runs.
    if (result.holder && !edited.current.holder) setHolder(result.holder);
    if (result.account) {
      setAccount(current => {
        const nextAccount = current || result.account;
        setConfirmation(nextAccount === result.account ? result.confirmation : "");
        return nextAccount;
      });
    }
    if (result.ifsc && !edited.current.ifsc) setIfsc(result.ifsc);
    if (result.bankName && !edited.current.bankName) setBankName(result.bankName);
    if (result.branch && !branchEdited.current) setBranch(result.branch);
    setError(null);
  };

  const submit = async () => {
    if (saving || scanning) return;
    const input = { holder, account, confirmation, ifsc, bankName };
    const invalid = validateBankInput(input);
    if (invalid) { setError(invalid); return; }
    setError(null); setSaving(true);
    const res = await submitMyBankDetails(input);
    setSaving(false);
    if ("error" in res) {
      setError(SUBMIT_BANK_ERRORS[res.error]);
      if (res.bank) onBankChanged?.(res.bank);
      return;
    }
    setAccount(""); setConfirmation(""); onSubmitted(res.bank);
  };

  const field = (id: string, label: string, icon: JSX.Element, input: JSX.Element, name: BankField) => {
    const fieldError = bankErrorField(error) === name ? error : null;
    return (
      <div className={review.includes(name as PassbookKey) ? "space-y-1 rounded border border-warning p-2" : "space-y-1"}>
        <Label htmlFor={id} className="text-sm font-medium">{displayText(label)}</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</span>
          {input}
        </div>
        {fieldError && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{displayText(fieldError)}</p>}
      </div>
    );
  };
  const cls = "h-11 rounded-lg pl-10 text-base";

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }} data-testid="bank-form" autoComplete="off">
      <PassbookScanCard onDetected={applyScan} onScanningChange={setScanning} disabled={saving} />
      {field("bank-holder", "Account holder name", <User className="h-4 w-4" />, <Input id="bank-holder" className={cls} value={holder} onChange={(e) => { setHolder(e.target.value); edited.current.holder = true; setError(null); }} maxLength={100} />, "holder")}
      {field("bank-account", "Bank account number", <Hash className="h-4 w-4" />, <Input id="bank-account" className={cls} inputMode="numeric" pattern="[0-9]*" value={account} onChange={(e) => { setAccount(e.target.value.replace(/\D/g, "")); setConfirmation(""); setError(null); }} maxLength={18} />, "account")}
      {field("bank-confirm", "Confirm account number", <Hash className="h-4 w-4" />, <Input id="bank-confirm" className={cls} inputMode="numeric" pattern="[0-9]*" value={confirmation} onChange={(e) => { setConfirmation(e.target.value.replace(/\D/g, "")); setError(null); }} maxLength={18} onPaste={(e) => e.preventDefault()} />, "confirmation")}
      {field("bank-ifsc", "IFSC code", <KeyRound className="h-4 w-4" />, <Input id="bank-ifsc" className={`${cls} uppercase`} value={ifsc} onChange={(e) => { setIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); edited.current.ifsc = true; setError(null); }} maxLength={11} placeholder="HDFC0001234" />, "ifsc")}
      {field("bank-name", "Bank name", <Building2 className="h-4 w-4" />, <Input id="bank-name" className={cls} value={bankName} onChange={(e) => { setBankName(e.target.value); edited.current.bankName = true; setError(null); }} maxLength={60} />, "bankName")}
      <div className={review.includes("branch") ? "space-y-1 rounded border border-warning p-2" : "space-y-1"}><Label htmlFor="bank-branch">{displayText("Branch name")}</Label><Input id="bank-branch" value={branch} maxLength={100} onChange={e => { setBranch(e.target.value); branchEdited.current = true; }} /><p className="text-xs text-muted-foreground">{displayText("For your review only; not submitted to the bank.")}</p></div>
      {error && !bankErrorField(error) && <p role="alert" className="text-sm text-destructive">{displayText(error)}</p>}
      <Button type="submit" className="w-full h-11 rounded-lg text-base" disabled={saving || scanning} data-testid="bank-submit">
        {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{displayText("Saving...")}</> : displayText(initialBank ? "Save Changes" : "Submit bank details")}
      </Button>
      {onCancel && <Button type="button" variant="outline" className="w-full h-11" disabled={saving || scanning} onClick={onCancel}>{displayText("Cancel")}</Button>}
    </form>
  );
}
