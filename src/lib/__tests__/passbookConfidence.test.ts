import { afterEach, describe, expect, it, vi } from "vitest";
import { assessScanReadings, fieldsNeedingReview, isCompleteScan } from "../passbookConfidence";
import { applyIfscDirectory, lookupIfsc } from "../passbookDirectory";
import { scanToForm } from "../passbookText";
import { fieldsFromReadings, fieldsFromNativeReadings } from "../passbookScan";
import { documentTextBand } from "../passbookImage";

const fields = { holder: "ASHA RAO", account: "00123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank", branch: "TEST ROAD" };
const scores = { holder: 98, account: 98, ifsc: 98, bankName: 98, branch: 98 };
afterEach(() => vi.unstubAllGlobals());
describe("scan field evidence", () => {
  it("uses real native field scores for high-confidence confirmation", () => {
    const text = "Name: ASHA RAO\nAccount No: 00123456789\nIFSC: HDFC0001234\nBranch: TEST ROAD\nHDFC BANK";
    const result = fieldsFromNativeReadings([{ text, lines: text.split("\n").map(text => ({ text, confidence: 98 })) }]);
    expect(result.account).toBe("00123456789");
    expect(result.confidence?.account).toBe("high");
    expect(scanToForm(result).confirmation).toBe("00123456789");
  });
  it("copies readable native digits without promoting confidence", () => {
    const text = "Account No: 00123456789";
    for (const confidence of [undefined, 60, NaN, 101]) {
      const result = fieldsFromNativeReadings([{ text, lines: [{ text, confidence }] }]);
      expect(result.account).toBe("00123456789");
      expect(scanToForm(result).confirmation).toBe("00123456789");
    }
  });
  it("keeps conflicting native digits blank despite high scores", () => {
    const readings = ["Account No: 00123456789", "Account No: 00123456788"].map(text => ({ text, lines: [{ text, confidence: 99 }] }));
    expect(fieldsFromNativeReadings(readings).account).toBe("");
  });
  it("prioritizes neutral account paper below a colourful cover, but never crops a uniform page", () => {
    const width = 120, height = 240, rgba = new Uint8ClampedArray(width * height * 4).fill(255);
    expect(documentTextBand(rgba, width, height)).toBeNull();
    for (let y = 0; y < 120; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; rgba[i] = 20; rgba[i + 1] = 80; rgba[i + 2] = 200; }
    expect(documentTextBand(rgba, width, height)).toEqual({ y: 96, height: 144 });
  });
  it("native numeric disagreements cannot win by repetition", () => {
    expect(fieldsFromReadings(["Account No: 00123456789", "Account No: 00123456788", "Account No: 00123456788"]).account).toBe("");
  });
  it("never promotes repeated weak name readings to high confidence", () => {
    const weak = { fields, scores: { ...scores, holder: 60 } };
    const result = assessScanReadings([weak, weak, weak]);
    expect(result.confidence?.holder).toBe("review");
    expect(isCompleteScan(result)).toBe(false);
  });
  it("keeps a pixel-refined conflicting name as a review candidate, not a verified fact", () => {
    const result = assessScanReadings([{ fields: { ...fields, holder: "ASHA RAD" }, scores }], { fields, scores });
    expect(result.holder).toBe(fields.holder);
    expect(result.confidence?.holder).toBe("review");
  });
  it.each(["account", "ifsc"] as const)("refuses conflicting %s even if the wrong reading repeats", key => {
    const changed = { fields: { ...fields, [key]: key === "account" ? "00123456788" : "HDFC0001235" }, scores };
    expect(assessScanReadings([{ fields, scores }, changed, changed])[key]).toBe("");
  });
  it("high confidence requires strong field evidence, not merely nonempty strings", () => {
    expect(isCompleteScan(assessScanReadings([{ fields, scores }]))).toBe(true);
    expect(fieldsNeedingReview(assessScanReadings([{ fields, scores: {} }]))).toContain("holder");
  });
  it("copies review digits while retaining the confidence warning", () => {
    const result = scanToForm({ ...fields, confidence: { account: "review" } });
    expect(result.confirmation).toBe(fields.account);
    expect(result.confidence?.account).toBe("review");
  });
  it("directory fills bank/branch but does not verify a holder or change digits", () => {
    const result = applyIfscDirectory({ ...fields, confidence: { holder: "review", ifsc: "review" } }, { ifsc: fields.ifsc, bank: "Directory Bank", branch: "Directory Branch" });
    expect(result).toMatchObject({ account: fields.account, holder: fields.holder, ifsc: fields.ifsc, bankName: "Directory Bank", branch: "Directory Branch", confidence: { holder: "review", ifsc: "review", bankName: "directory", branch: "directory" } });
  });
  it("ignores a directory response for a different IFSC", () => {
    expect(applyIfscDirectory(fields, { ifsc: "HDFC0004321", bank: "Other", branch: "Other" })).toEqual(fields);
  });
  it("sends only the public IFSC without credentials or referrer", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ IFSC: fields.ifsc, BANK: fields.bankName, BRANCH: fields.branch }) });
    vi.stubGlobal("fetch", fetcher);
    expect(await lookupIfsc(fields.ifsc)).toMatchObject({ ifsc: fields.ifsc, bank: fields.bankName });
    expect(fetcher).toHaveBeenCalledWith(`https://ifsc.razorpay.com/${fields.ifsc}`, expect.objectContaining({ credentials: "omit", referrerPolicy: "no-referrer" }));
  });
  it("invalid IFSC never causes a directory request", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect(await lookupIfsc("HDFCO001234")).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("network failure leaves editable local readings unchanged", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(applyIfscDirectory(fields, await lookupIfsc(fields.ifsc))).toEqual(fields);
  });
  it("rejects mismatched directory payloads", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ IFSC: "HDFC0000001", BANK: "HDFC Bank", BRANCH: "TEST" }) }));
    expect(await lookupIfsc(fields.ifsc)).toBeNull();
  });
});