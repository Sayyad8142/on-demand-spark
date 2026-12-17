import { duringCriticalOperation } from "@/lib/criticalOperations";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { mergeDocumentReadings, parsePassbookText, type PassbookFields } from "./passbookText";
import { binarize, crop, documentTextBand, rotate90, splitWideGaps, stretchContrast, toGray, type Gray } from "./passbookImage";

import { assessScanReadings, type ScanReading, type PassbookKey } from "./passbookConfidence";
import { applyIfscDirectory, lookupIfsc } from "./passbookDirectory";

export type PassbookSource = "camera" | "gallery";
type NativeReading = { text: string; lines?: Array<{ text: string; confidence?: number }> };
const nativeScanner = registerPlugin<{ scan(options: { source: PassbookSource }): Promise<{ text: string; texts?: string[]; readings?: NativeReading[] }> }>("PassbookScanner");
export const hasNativePassbookScanner = () => Capacitor.getPlatform() === "android";

/** Parses every native reading separately and keeps only values the readings agree on. */
export function fieldsFromReadings(texts: string[]): PassbookFields {
  const readings = texts.filter((t) => typeof t === "string" && t.trim()).map(parsePassbookText);
  return mergeDocumentReadings(readings);
}

/** Only actual native word scores qualify; legacy plugins remain review-only. */
export function fieldsFromNativeReadings(readings: NativeReading[]): PassbookFields {
  return assessScanReadings(readings.map(observed => {
    const fields = parsePassbookText(observed.text);
    const scores: ScanReading["scores"] = {};
    for (const line of observed.lines || []) {
      const parsed = parsePassbookText(line.text);
      for (const key of ["holder", "account", "ifsc", "bankName", "branch"] as const) {
        if (parsed[key] && parsed[key] === fields[key]) {
          const score = typeof line.confidence === "number" && Number.isFinite(line.confidence) && line.confidence >= 0 && line.confidence <= 100 ? line.confidence : 0;
          scores[key] = Math.min(scores[key] ?? 100, score);
        }
      }
    }
    return { fields, scores };
  }));
}

type TesseractLine = { text: string; confidence?: number; bbox: { x0?: number; x1?: number; y0: number; y1: number }; words?: Array<{ text: string; confidence?: number; bbox: { x0: number; x1: number } }> };
type TesseractData = { text: string; blocks?: Array<{ paragraphs?: Array<{ lines?: TesseractLine[] }> }> | null };

/** Rebuilds Tesseract output line by line, splitting at wide gaps (e.g. pattern noise beside a name). */
export function textFromTesseract(data: TesseractData): string {
  const lines = data.blocks?.flatMap((b) => b.paragraphs?.flatMap((p) => p.lines ?? []) ?? []) ?? [];
  if (!lines.length) return data.text || "";
  return lines.flatMap((line) => line.words?.length
    ? splitWideGaps(line.words.map((w) => ({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1 })), line.bbox.y1 - line.bbox.y0)
    : [line.text.trim()]).join("\n");
}

function toCanvas(img: Gray): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("unavailable");
  const rgba = new ImageData(img.width, img.height);
  for (let i = 0, j = 0; j < img.data.length; i += 4, j++) { rgba.data[i] = rgba.data[i + 1] = rgba.data[i + 2] = img.data[j]; rgba.data[i + 3] = 255; }
  ctx.putImageData(rgba, 0, 0);
  return canvas;
}

const labelled = (line: TesseractLine) => /(?:^|\b)(?:name|[‘'’]?[ln]?ame|account|ccount|a\s*\/\s*c|IFSC|branch)\s*(?:no\.?|code|name)?\s*[:：]/i.test(line.text);
const linesOf = (data: TesseractData) => data.blocks?.flatMap(b => b.paragraphs?.flatMap(p => p.lines ?? []) ?? []) ?? [];

function reading(data: TesseractData): ScanReading {
  const fields = fieldsFromReadings([textFromTesseract(data), data.text || ""]);
  const scores: Partial<Record<PassbookKey, number>> = {};
  for (const line of linesOf(data)) {
    const parsed = parsePassbookText(line.text);
    for (const key of ["holder", "account", "ifsc", "bankName", "branch"] as const) {
      if (parsed[key] && fields[key] === parsed[key]) {
        const words = line.words?.filter(w => !/^(?:name|account|ccount|ifsc|branch|no|code)[:.]?$/i.test(w.text));
        const score = words?.length ? Math.min(...words.map(w => w.confidence ?? 0)) : line.confidence ?? 0;
        scores[key] = Math.min(scores[key] ?? 100, score);
      }
    }
  }
  return { fields, scores };
}

/** One layout pass; only the account section and uncertain labelled lines are re-read.
 * All image processing stays on-device. Directory requests contain only a public IFSC.
 */
async function scanPassbookInternal(source: PassbookSource, file?: File, signal?: AbortSignal): Promise<PassbookFields> {
  const finish = async (fields: PassbookFields) => {
    if (signal?.aborted) throw new Error("cancelled");
    return applyIfscDirectory(fields, await lookupIfsc(fields.ifsc, signal));
  };
  if (hasNativePassbookScanner()) {
    const result = await nativeScanner.scan({ source });
    if (signal?.aborted) throw new Error("cancelled");
    const scored = Array.isArray(result.readings) && result.readings.length > 0;
    const fields = scored ? fieldsFromNativeReadings(result.readings!)
      : { ...fieldsFromReadings(Array.isArray(result.texts) && result.texts.length ? result.texts : [result.text]),
          confidence: { holder: "review", account: "review", ifsc: "review", bankName: "review", branch: "review" } as const };
    // Local console only: fixed field-presence flags, no values or native/raw payload.
    console.debug("[PassbookScan]", { revision: 2, platform: "android", source,
      extracted: Object.fromEntries((["holder", "account", "ifsc", "bankName", "branch"] as const).map(key => [key, !!fields[key]])),
      confidence: fields.confidence });
    // Released native plugins have no field confidence. Never invent it from agreement.
    return finish(fields);
  }
  if (!file || !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) throw new Error("invalid_image");
  const { createWorker } = await import("tesseract.js");
  if (signal?.aborted) throw new Error("cancelled");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("unsupported_image"); });
  const longSide = Math.max(bitmap.width, bitmap.height);
  const scale = longSide < 1400 ? Math.min(2, 2000 / longSide) : Math.min(1.5, 2200 / longSide);
  const source2d = document.createElement("canvas");
  source2d.width = Math.max(1, Math.floor(bitmap.width * scale));
  source2d.height = Math.max(1, Math.floor(bitmap.height * scale));
  const ctx = source2d.getContext("2d", { willReadFrequently: true });
  if (!ctx) { bitmap.close(); throw new Error("unavailable"); }
  ctx.drawImage(bitmap, 0, 0, source2d.width, source2d.height); bitmap.close();
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  const cancel = () => { if (worker) void worker.terminate(); };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    // Cache MODEL bytes only, not images/results. Still lazy and terminated after every scan.
    worker = await createWorker("eng", 1, { cacheMethod: "write", logger: () => {}, errorHandler: () => {} });
    if (signal?.aborted) throw new Error("cancelled");
    const recognize = async (canvas: HTMLCanvasElement, mode = "3") => {
      if (signal?.aborted) throw new Error("cancelled");
      await worker!.setParameters({ tessedit_pageseg_mode: mode as import("tesseract.js").PSM });
      const { data } = await worker!.recognize(canvas, {}, { text: true, blocks: true });
      if (signal?.aborted) throw new Error("cancelled");
      return data as TesseractData;
    };
    const band = documentTextBand(ctx.getImageData(0, 0, source2d.width, source2d.height).data, source2d.width, source2d.height);
    let data: TesseractData;
    if (band) {
      const section = document.createElement("canvas");
      section.width = source2d.width; section.height = band.height;
      try {
        section.getContext("2d")!.drawImage(source2d, 0, band.y, source2d.width, band.height, 0, 0, section.width, section.height);
        data = await recognize(section);
        for (const line of linesOf(data)) { line.bbox.y0 += band.y; line.bbox.y1 += band.y; }
      } finally { section.width = 0; section.height = 0; }
      if (linesOf(data).filter(labelled).length < 2) data = await recognize(source2d);
    } else data = await recognize(source2d);
    let useful = linesOf(data).filter(labelled);
    // Try other orientations only when no account section was observed, not on every scan.
    if (useful.length < 2) {
      const gray = toGray(ctx.getImageData(0, 0, source2d.width, source2d.height).data, source2d.width, source2d.height);
      for (const turn of [1, -1, 2]) {
        const img = turn === 2 ? rotate90(rotate90(gray, true), true) : rotate90(gray, turn > 0);
        const canvas = toCanvas(img);
        try {
          const candidate = await recognize(canvas);
          if (linesOf(candidate).filter(labelled).length > useful.length) {
            data = candidate; useful = linesOf(data).filter(labelled);
            source2d.width = canvas.width; source2d.height = canvas.height;
            ctx.drawImage(canvas, 0, 0);
          }
          if (useful.length >= 2) break;
        } finally { canvas.width = 0; canvas.height = 0; }
      }
    }
    const readings = [reading(data)];
    let refinedHolder: ScanReading | undefined;
    if (useful.length) {
      // Geometry comes from observed labels; no document/bank-specific coordinates.
      const top = Math.max(0, Math.min(...useful.map(l => l.bbox.y0)) - 40);
      const bottom = Math.min(source2d.height, Math.max(...useful.map(l => l.bbox.y1)) + 320);
      const gray = toGray(ctx.getImageData(0, 0, source2d.width, source2d.height).data, source2d.width, source2d.height);
      const region = toCanvas(stretchContrast(crop(gray, { x: 0, y: top, width: gray.width, height: bottom - top })));
      try {
        const regionData = await recognize(region);
        readings.push(reading(regionData));
        for (const line of linesOf(regionData).filter(labelled)) {
          if (!useful.some(existing => Math.abs(existing.bbox.y0 - (line.bbox.y0 + top)) < 15))
            useful.push({ ...line, bbox: { ...line.bbox, y0: line.bbox.y0 + top, y1: line.bbox.y1 + top } });
        }
      }
      finally { region.width = 0; region.height = 0; }
      // Max three small numeric/name crops. Raw-line mode + adaptive threshold recovers
      // faded strokes; a conflicting name is shown as a candidate requiring review.
      for (const line of useful.filter(l => /ame\s*[:：]|(?:a?ccount|IFSC)/i.test(l.text)).slice(0, 3)) {
        const bb = line.bbox;
        if (bb.x0 === undefined || bb.x1 === undefined) continue;
        const left = Math.max(0, bb.x0 - 12), y = Math.max(0, bb.y0 - 10);
        const nextLabel = line.words?.find(word => /^(?:MICR|CIF|nominee|nomination)[:.]?$/i.test(word.text));
        const beforeNext = nextLabel && line.words?.filter(word => word.bbox.x1 < nextLabel.bbox.x0);
        const right = beforeNext?.length ? Math.max(...beforeNext.map(word => word.bbox.x1)) : bb.x1;
        const width = Math.min(source2d.width, right + 12) - left, height = Math.min(source2d.height, bb.y1 + 10) - y;
        if (width <= 0 || height <= 0) continue;
        const canvas = document.createElement("canvas");
        const isName = /ame\s*[:：]/i.test(line.text);
        const zoom = isName ? 2 : 1;
        canvas.width = width * zoom; canvas.height = height * zoom;
        try {
          const context = canvas.getContext("2d", { willReadFrequently: true })!;
          context.drawImage(source2d, left, y, width, height, 0, 0, canvas.width, canvas.height);
          const pixels = toGray(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          const enhanced = toCanvas(isName ? binarize(pixels, 15, 8) : stretchContrast(pixels));
          try {
            const refined = reading(await recognize(enhanced, isName ? "13" : "7"));
            if (refined.fields.holder) refinedHolder = refined;
            else readings.push(refined);
          } finally { enhanced.width = 0; enhanced.height = 0; }
        } finally { canvas.width = 0; canvas.height = 0; }
      }
    }
    return finish(assessScanReadings(readings, refinedHolder));
  } finally {
    signal?.removeEventListener("abort", cancel);
    if (worker) await worker.terminate().catch(() => {});
    source2d.width = 0; source2d.height = 0;
  }
}

export function scanPassbook(source: PassbookSource, file?: File, signal?: AbortSignal): Promise<PassbookFields> {
  return duringCriticalOperation(() => scanPassbookInternal(source, file, signal));
}
