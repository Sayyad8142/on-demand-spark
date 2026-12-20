import { validUpiSyntax } from '@/lib/smartPayout';
import { useState, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PassbookScanCard } from '@/components/bank/PassbookScanCard';
import { BankFields, BankSecurityNote } from '@/components/bank/BankFields';
import { validateBankInput } from '@/lib/bankValidation';
import { mergeBankScan, type BankFormValues, type BankFormKey, type BankManualEdits } from '@/lib/bankFormScan';
import type { PassbookKey } from '@/lib/passbookConfidence';
import { smartText, type SmartLanguage } from '@/i18n/smartPayoutMessages';
/** NO submission, upload, registration, beneficiary creation or persisted values. */
export function SmartSignupPreview({ lang, upiAuthorized, upiExecutionAuthorized=false, showUpi=true, onSkip }: { lang: SmartLanguage; upiAuthorized: boolean; upiExecutionAuthorized?: boolean; showUpi?: boolean; onSkip: () => void }) {
  const t = (k: Parameters<typeof smartText>[0]) => smartText(k, lang);
  const [upi, setUpi] = useState('');
  const [choice, setChoice] = useState<'bank'|'upi'>('bank');
  const [values, setValues] = useState<BankFormValues>({ holder: '', account: '', confirmation: '', ifsc: '', bankName: '', branch: '' });
  const latest = useRef(values); latest.current = values;
  const manual = useRef<BankManualEdits>({});
  const [review, setReview] = useState<PassbookKey[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [notice, setNotice] = useState(false);
  const change = (key: BankFormKey, value: string) => { manual.current[key] = true; setValues(prev => ({ ...prev, [key]: value, ...(key === 'account' ? { confirmation: '' } : {}), ...(key === 'ifsc' ? { bankName: manual.current.bankName ? prev.bankName : '', branch: manual.current.branch ? prev.branch : '' } : {}) })); setError(null); setNotice(false); };
  const directory = useCallback((entry: { ifsc: string; bank: string; branch: string }) => { setValues(prev => prev.ifsc !== entry.ifsc ? prev : { ...prev, bankName: manual.current.bankName ? prev.bankName : entry.bank, branch: manual.current.branch ? prev.branch : entry.branch }); }, []);
  return <section className="space-y-5"><h2 className="text-2xl font-semibold">{t('signup')}</h2><div className="grid grid-cols-2 gap-2"><Button variant={choice === 'bank' ? 'default' : 'outline'} className="h-auto min-h-12 whitespace-normal" disabled={scanning} onClick={() => setChoice('bank')}>{t('bank')}</Button>{showUpi && <Button variant={choice === 'upi' ? 'default' : 'outline'} className="h-auto min-h-12 whitespace-normal" disabled={scanning} onClick={() => setChoice('upi')}>{t('upi')}</Button>}</div>
    {choice === 'upi' ? <form className="space-y-4" noValidate autoComplete="off" onSubmit={e => { e.preventDefault(); if (!upiAuthorized || !validUpiSyntax(upi)) return; setUpi(''); setNotice(true); }}><p className="text-sm leading-relaxed">{t(upiAuthorized && !upiExecutionAuthorized ? 'temporaryUpiHold' : upiExecutionAuthorized ? 'upiHelp' : 'upiOff')}</p><label htmlFor="candidate-upi" className="block text-sm">{t('upi')}</label><Input id="candidate-upi" disabled={!upiAuthorized} value={upi} onChange={e => { setUpi(e.target.value); setNotice(false); }} maxLength={128} autoComplete="off" aria-describedby="upi-off" /><p id="upi-off" role="status" className="text-sm text-muted-foreground">{t(!upiAuthorized ? 'upiOff' : validUpiSyntax(upi) ? 'upiSyntaxOnly' : 'upiFormat')}</p><Button type="submit" disabled={!upiAuthorized || !validUpiSyntax(upi)} className="w-full rounded-xl h-auto min-h-12 whitespace-normal">{t('save')}</Button>{notice && <p role="status" className="text-sm text-muted-foreground">{t('upiSyntaxOnly')}</p>}</form> : <><div><h3 className="font-semibold">{t('bankBenefit')}</h3><p className="text-sm text-muted-foreground mt-1">{t('bankQualifier')}</p></div><PassbookScanCard onScanningChange={setScanning} onDetected={fields => { const next = mergeBankScan(latest.current, fields, manual.current); setValues(next.values); setReview(next.review); return next.values; }} /><form className="space-y-5" noValidate autoComplete="off" onSubmit={e => { e.preventDefault(); if (scanning) return; const invalid = validateBankInput(values); setError(invalid); if (!invalid) { setNotice(true); setValues(prev => ({ ...prev, account: '', confirmation: '' })); } }}><BankFields values={values} onChange={change} review={review} error={error} onDirectory={directory} /><BankSecurityNote /><Button disabled={scanning} type="submit" className="w-full rounded-xl h-auto min-h-12 whitespace-normal">{t('save')}</Button>{notice && <p role="status" className="text-sm text-muted-foreground">{t('notSubmitted')}</p>}</form></>}
    <p className="text-sm text-muted-foreground">{t('missing')}</p><Button variant="ghost" disabled={scanning} className="w-full min-h-12 h-auto whitespace-normal" onClick={onSkip}>{t('skip')}</Button>
  </section>;
}
