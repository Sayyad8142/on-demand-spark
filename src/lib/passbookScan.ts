import { duringCriticalOperation } from "@/lib/criticalOperations";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { countPassbookFields, hasRequiredPassbookFields, mergeDocumentReadings, parsePassbookText, PASSBOOK_FIELD_COUNT, type PassbookFields } from "./passbookText";
import { binarize, crop, documentBounds, rotate90, sharpen, splitWideGaps, stretchContrast, toGray, type Gray } from "./passbookImage";

export type PassbookSource = "camera" | "gallery";
const nativeScanner = registerPlugin<{ scan(options: { source: PassbookSource }): Promise<{ text: string; texts?: string[] }> }>("PassbookScanner");
export const hasNativePassbookScanner = () => Capacitor.getPlatform() === "android";

/** Parses every native reading separately and keeps only values the readings agree on. */
export function fieldsFromReadings(texts: string[]): PassbookFields {
  const readings = texts.filter((t) => typeof t === "string" && t.trim()).map(parsePassbookText);
  return mergeDocumentReadings(readings);
}

type TesseractLine = { text: string; bbox: { x0?: number; x1?: number; y0: number; y1: number }; words?: Array<{ text: string; bbox: { x0: number; x1: number } }> };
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

/** Images never go to Supabase/OCR APIs; only reviewed form values are submitted. */
async function scanPassbookInternal(source: PassbookSource, file?: File, signal?: AbortSignal): Promise<PassbookFields> {
  if (hasNativePassbookScanner()) {
    const result = await nativeScanner.scan({ source });
    if (signal?.aborted) throw new Error("cancelled");
    return fieldsFromReadings(Array.isArray(result.texts) && result.texts.length ? result.texts : [result.text]);
  }
  if (!file || !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) throw new Error("invalid_image");
  // Lazy load only after a worker chooses a picture. Model downloads contain no bank data.
  const { createWorker } = await import("tesseract.js");
  if (signal?.aborted) throw new Error("cancelled");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("unsupported_image"); });
  // Small photos are enlarged (up to 2x) so thin print stays readable; large ones are reduced.
  const longSide = Math.max(bitmap.width, bitmap.height);
  const scale = longSide < 1400 ? Math.min(2, 2000 / longSide) : Math.min(1, 2400 / longSide);
  const source2d = document.createElement("canvas");
  source2d.width = Math.max(1, Math.round(bitmap.width * scale));
  source2d.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = source2d.getContext("2d", { willReadFrequently: true });
  if (!ctx) { bitmap.close(); throw new Error("unavailable"); }
  ctx.drawImage(bitmap, 0, 0, source2d.width, source2d.height);
  bitmap.close();
  let gray = toGray(ctx.getImageData(0, 0, source2d.width, source2d.height).data, source2d.width, source2d.height);
  const bounds = documentBounds(gray);
  // Keep the full page first: stamps/shadows can fool automatic page bounds.
  const pageCrop = bounds ? crop(gray, bounds) : null;
  const enhanced = sharpen(stretchContrast(gray));

  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  const cancel = () => { if (worker) void worker.terminate(); };
  signal?.addEventListener("abort", cancel, { once: true });
  const canvases: HTMLCanvasElement[] = [];
  try {
    worker = await createWorker("eng", 1, { cacheMethod: "none", logger: () => {}, errorHandler: () => {} });
    if (signal?.aborted) throw new Error("cancelled");
    // Preserve a colour reading as well: grayscale can erase thin, faded letter strokes.
    const original = await worker.recognize(source2d, {}, { text: true, blocks: true });
    const originalReadings = [original.data.text || "", textFromTesseract(original.data as TesseractData)].map(parsePassbookText);
    const read = async (img: Gray) => {
      if (signal?.aborted) throw new Error("cancelled");
      const canvas = toCanvas(img); canvases.push(canvas);
      try {
        const { data } = await worker!.recognize(canvas, {}, { text: true, blocks: true });
        if (signal?.aborted) throw new Error("cancelled");
        return { fields: fieldsFromReadings([textFromTesseract(data as TesseractData), data.text || ""]), confidence: Number(data.confidence) || 0 };
      } finally { canvas.width = 0; canvas.height = 0; canvases.pop(); }
    };
    // Gallery documents may be sideways or upside down in either aspect ratio.
    const turns = [0, 1, -1, 2];
    const rotate = (img: Gray, turn: number) => turn === 2 ? rotate90(rotate90(img, true), true) : turn ? rotate90(img, turn > 0) : img;
    let best = { turn: 0, fields: { holder: "", account: "", ifsc: "", bankName: "" } as PassbookFields, score: -1 };
    for (const turn of turns) {
      const result = await read(rotate(gray, turn));
      const score = countPassbookFields(result.fields) * 100 + result.confidence;
      if (score > best.score) best = { turn, fields: result.fields, score };
      if (countPassbookFields(result.fields) === PASSBOOK_FIELD_COUNT) break;
    }
    const orient = (img: Gray) => rotate(img, best.turn);
    // Up to three clean-ups of the same photo; a field keeps the value most passes agree on.
    const readings = [...originalReadings, best.fields];
    const merged = () => mergeDocumentReadings(readings);
    // Colourful covers can dominate whole-page contrast. Enhance each half independently,
    // keeping the entire page readings too; never change uncertain digits to make a match.
    const upright = orient(gray);
    if (!hasRequiredPassbookFields(merged())) {
      for (const y of [0, Math.floor(upright.height / 2)]) {
        const region = crop(upright, { x: 0, y, width: upright.width, height: y === 0 ? Math.floor(upright.height / 2) : upright.height - y });
        readings.push((await read(stretchContrast(region))).fields);
      }
    }
    if (pageCrop && countPassbookFields(merged()) < PASSBOOK_FIELD_COUNT) readings.push((await read(orient(pageCrop))).fields);
    if (countPassbookFields(merged()) < PASSBOOK_FIELD_COUNT) readings.push((await read(orient(enhanced))).fields);
    if (countPassbookFields(merged()) < PASSBOOK_FIELD_COUNT) readings.push((await read(orient(binarize(enhanced)))).fields);
    // Re-read recognised labelled lines in their original colour and geometry. No
    // image-specific coordinates; numeric fields still go through conflict-safe voting.
    const lines = (original.data as TesseractData).blocks?.flatMap(b => b.paragraphs?.flatMap(p => p.lines ?? []) ?? []) ?? [];
    const refined: PassbookFields[] = [];
    await worker.setParameters({ tessedit_pageseg_mode: "7" as import("tesseract.js").PSM });
    for (const line of lines.filter(l => /(?:^|\b)(?:name|[‘'’]?ame|account|ccount|IFSC|branch)\s*(?:no\.?|code|name)?\s*[:：]/i.test(l.text)).slice(0, 8)) {
      if (signal?.aborted) throw new Error("cancelled");
      const bb = line.bbox;
      if (bb.x0 === undefined || bb.x1 === undefined) continue;
      const left = Math.max(0, bb.x0 - 5), top = Math.max(0, bb.y0 - 5);
      const { data } = await worker.recognize(source2d, { rectangle: { left, top, width: Math.min(source2d.width, bb.x1 + 5) - left, height: Math.min(source2d.height, bb.y1 + 5) - top } });
      refined.push(parsePassbookText(data.text || ""));
    }
    const refinement = mergeDocumentReadings(refined);
    readings.push(...refined, refinement);
    const result = merged();
    return result;
  } finally {
    signal?.removeEventListener("abort", cancel);
    if (worker) await worker.terminate().catch(() => {});
    source2d.width = 0; source2d.height = 0;
    for (const canvas of canvases) { canvas.width = 0; canvas.height = 0; }
  }
}

export function scanPassbook(source: PassbookSource, file?: File, signal?: AbortSignal): Promise<PassbookFields> {
  return duringCriticalOperation(() => scanPassbookInternal(source, file, signal));
}
