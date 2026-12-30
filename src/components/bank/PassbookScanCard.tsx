import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { hasNativePassbookScanner, scanPassbook, type PassbookSource } from "@/lib/passbookScan";
import { countPassbookFields, scanToForm, type PassbookFields } from "@/lib/passbookText";
import type { BankFormValues } from "@/lib/bankFormScan";

import { PASSBOOK_KEYS } from "@/lib/passbookConfidence";

export function PassbookScanCard({ onDetected, onScanningChange, disabled = false, scanner = scanPassbook, compact = false, autoStart = false }: {
  onDetected: (fields: PassbookFields) => BankFormValues | void;
  onScanningChange: (scanning: boolean) => void;
  disabled?: boolean; scanner?: typeof scanPassbook; compact?: boolean; autoStart?: boolean;
}) {
  useWorkerLanguage();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const lastSource = useRef<PassbookSource>("gallery");
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const scan = async (source: PassbookSource, file?: File) => {
    if (busy.current || disabled) return;
    busy.current = true;
    lastSource.current = source;
    const task = new AbortController();
    controller.current = task;
    setScanning(true); onScanningChange(true); setMessage(null);
    // Native selection may involve time in the camera/gallery. Web recognition is bounded;
    // abort terminates the local OCR worker and permits a fresh, explicit image selection.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const fields = await (hasNativePassbookScanner() ? scanner(source, file, task.signal) : Promise.race([
        scanner(source, file, task.signal),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new Error("scan_timeout")); task.abort(); }, 90000); }),
      ]));
      if (task.signal.aborted) return;
      // Every readable field is filled on its own; failure is shown only when nothing was read.
      const found = countPassbookFields(fields) > 0;
      const populated = onDetected(fields) || scanToForm(fields);
      if (hasNativePassbookScanner()) console.debug("[PassbookScanForm]", { revision: 2, source,
        populated: Object.fromEntries(PASSBOOK_KEYS.map(key => [key, !!populated[key]])),
        confirmation: !!populated.confirmation, code: found ? "applied" : "not_detected" });
      const complete = PASSBOOK_KEYS.filter(key => key !== "branch").every(key => !!fields[key] && !!populated[key] && fields.confidence?.[key] !== "review") &&
        populated.account === populated.confirmation && /^\d{9,18}$/.test(populated.account);
      setMessage(complete
        ? { success: true, text: "Bank details scanned successfully. Please review your details." }
        : { success: false, text: found ? "Some bank details could not be detected. Please complete the highlighted fields."
          : "Unable to read your passbook. Please try a clearer photo or enter your bank details manually." });
      // React has committed the parent inputs by the next animation frame.
      if (found) requestAnimationFrame(() => {
        if (task.signal.aborted) return;
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[id^="bank-"], input[id^="signup-acct"], input[id^="signup-ifsc"], input[id^="signup-bank"]'));
        const attention = inputs.find(input => !input.value || input.dataset.scanReview) || inputs[0];
        attention?.scrollIntoView?.({ block: "center", behavior: "auto" });
      });
    } catch (error: unknown) {
      const code = error && typeof error === "object" && "message" in error ? String(error.message) : "";
      if (task.signal.aborted && code !== "scan_timeout") return;
      if (code !== "cancelled") setMessage({ success: false, text: code === "invalid_image"
        ? "Choose a photo smaller than 12 MB, or enter the details manually."
        : code === "unsupported_image" ? "This image format cannot be opened. Choose a JPG or PNG photo."
        : "Something went wrong while scanning. Please try again." });
    } finally {
      if (timer) clearTimeout(timer);
      busy.current = false;
      if (controller.current === task) { setScanning(false); onScanningChange(false); }
    }
  };
  const choose = (source: PassbookSource) => {
    if (disabled || busy.current) return;
    if (hasNativePassbookScanner()) void scan(source);
    else (source === "camera" ? camera : gallery).current?.click();
  };
  const picked = (input: HTMLInputElement, source: PassbookSource) => {
    const file = input.files?.[0];
    input.value = ""; // Never retain the selected image in the file control.
    if (file) void scan(source, file);
  };

  const started = useRef(false);
  useEffect(() => { if (!autoStart) started.current = false; if (autoStart && !started.current && !disabled) { started.current = true; choose("gallery"); } }, [autoStart, disabled]);

  return (
    <section className={compact ? "min-w-0 space-y-2" : "min-w-0 space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3"} aria-busy={scanning} aria-labelledby="passbook-scan-heading">
      {!compact && <><div className="flex items-center gap-2">
        <ScanLine className="h-4 w-4 shrink-0 text-muted-foreground" />
        <h2 id="passbook-scan-heading" className="text-sm font-semibold">{displayText("Scan passbook or cheque")}</h2>
      </div>
      <p className="text-sm text-muted-foreground">{displayText("Automatically fill your bank details.")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-12 min-w-0 gap-2 rounded-lg border-border/70 bg-background px-2 text-sm" disabled={scanning || disabled} onClick={() => choose("camera")} aria-label={displayText("Take Photo")}>
          <Camera className="h-4 w-4 shrink-0" />{displayText("Camera")}
        </Button>
        <Button type="button" variant="outline" className="h-12 min-w-0 gap-2 rounded-lg border-border/70 bg-background px-2 text-sm" disabled={scanning || disabled} onClick={() => choose("gallery")} aria-label={displayText("Upload from Gallery")}>
          <ImagePlus className="h-4 w-4 shrink-0" />{displayText("Gallery")}
        </Button>
      </div></>}
      {compact && <Button type="button" variant="ghost" className="min-h-12 gap-2 rounded-[14px] px-0 text-primary" disabled={scanning || disabled} onClick={() => choose("gallery")}><ScanLine className="h-5 w-5" aria-hidden/>{displayText("Scan Passbook")}</Button>}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label={displayText("Take Photo")} onChange={(e) => picked(e.currentTarget, "camera")} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" aria-label={displayText("Upload from Gallery")} onChange={(e) => picked(e.currentTarget, "gallery")} />
      {scanning && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />{displayText("Scanning your passbook. Please wait…")}</p>}
      {message && (
        <p role="status" className={message.success ? "flex items-start gap-1.5 text-xs font-medium text-foreground" : "text-sm text-muted-foreground"}>
          {message.success && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />}
          {displayText(message.text)}
        </p>
      )}
      {message && <Button type="button" variant="ghost" disabled={scanning || disabled} onClick={() => choose(lastSource.current)}>{displayText(message.success ? "Scan again" : "Retry Scan")}</Button>}

    </section>
  );
}
