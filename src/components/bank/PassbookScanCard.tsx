import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { hasNativePassbookScanner, scanPassbook, type PassbookSource } from "@/lib/passbookScan";
import { countPassbookFields, type PassbookFields } from "@/lib/passbookText";

import { fieldsNeedingReview, isCompleteScan } from "@/lib/passbookConfidence";

export function PassbookScanCard({ onDetected, onScanningChange, disabled = false }: {
  onDetected: (fields: PassbookFields) => void;
  onScanningChange: (scanning: boolean) => void;
  disabled?: boolean;
}) {
  useWorkerLanguage();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => () => controller.current?.abort(), []);

  const scan = async (source: PassbookSource, file?: File) => {
    if (busy.current || disabled) return;
    busy.current = true;
    const task = new AbortController();
    controller.current = task;
    setScanning(true); onScanningChange(true); setMessage(null); setMissing([]);
    // Native selection may involve time in the camera/gallery. Web recognition is bounded;
    // abort terminates the local OCR worker and permits a fresh, explicit image selection.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const fields = await (hasNativePassbookScanner() ? scanPassbook(source, file, task.signal) : Promise.race([
        scanPassbook(source, file, task.signal),
        new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new Error("scan_timeout")); task.abort(); }, 90000); }),
      ]));
      if (task.signal.aborted) return;
      // Every readable field is filled on its own; failure is shown only when nothing was read.
      const found = countPassbookFields(fields) > 0;
      if (found) onDetected(fields);
      if (found) setMissing(([
        ["holder", "Account holder name"], ["account", "Bank account number"],
        ["ifsc", "IFSC code"], ["bankName", "Bank name"], ["branch", "Branch name"],
       ] as const).filter(([key]) => fieldsNeedingReview(fields).includes(key)).map(([, label]) => label));
      setMessage(isCompleteScan(fields)
        ? { success: true, text: "Bank details detected. Please review and confirm." }
        : { success: false, text: found ? "Bank details scanned. Please verify the highlighted fields."
          : "Unable to read bank details. Please retake the photo or enter your details manually." });
    } catch (error: unknown) {
      const code = error && typeof error === "object" && "message" in error ? String(error.message) : "";
      if (task.signal.aborted && code !== "scan_timeout") return;
      if (code !== "cancelled") setMessage({ success: false, text: code === "invalid_image"
        ? "Choose a photo smaller than 12 MB, or enter the details manually."
        : code === "unsupported_image" ? "This image format cannot be opened. Choose a JPG or PNG photo."
        : "Scanning could not finish. Please retry Camera or Gallery, or enter your details manually." });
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

  return (
    <section className="min-w-0 rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2" aria-busy={scanning} aria-labelledby="passbook-scan-heading">
      <div className="flex items-center gap-2">
        <ScanLine className="h-5 w-5 shrink-0 text-primary" />
        <h2 id="passbook-scan-heading" className="text-sm font-semibold">{displayText("Scan Passbook / Cheque")}</h2>
      </div>
      <p className="text-xs text-muted-foreground">{displayText("Automatically fill your bank details.")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-10 min-w-0 bg-background px-2" disabled={scanning || disabled} onClick={() => choose("camera")} aria-label={displayText("Take Photo")}>
          <Camera className="h-4 w-4 shrink-0" />{displayText("Camera")}
        </Button>
        <Button type="button" variant="outline" className="h-10 min-w-0 bg-background px-2" disabled={scanning || disabled} onClick={() => choose("gallery")} aria-label={displayText("Upload from Gallery")}>
          <ImagePlus className="h-4 w-4 shrink-0" />{displayText("Gallery")}
        </Button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label={displayText("Take Photo")} onChange={(e) => picked(e.currentTarget, "camera")} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" aria-label={displayText("Upload from Gallery")} onChange={(e) => picked(e.currentTarget, "gallery")} />
      {scanning && <p role="status" className="flex items-center gap-2 text-xs text-primary"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />{displayText("Scanning your bank document…")}</p>}
      {message && (
        <p role="status" className={message.success ? "flex items-start gap-1.5 text-xs font-medium text-foreground" : "text-xs text-muted-foreground"}>
          {message.success && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />}
          {displayText(message.text)}
        </p>
      )}
      {missing.length > 0 && <div className="rounded border border-warning/40 p-2 text-xs" role="status">
        <ul className="list-disc pl-4">{missing.map(label => <li key={label}>{displayText(label)}</li>)}</ul>
      </div>}
    </section>
  );
}
