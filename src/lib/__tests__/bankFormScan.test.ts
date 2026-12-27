import { describe, expect, it } from "vitest";
import { mergeBankScan, type BankFormValues } from "../bankFormScan";
import { scanToForm } from "../passbookText";

const empty: BankFormValues = { holder: "", account: "", confirmation: "", ifsc: "", bankName: "", branch: "" };
const fields = { holder: "ASHA RAO", account: "00123456789", ifsc: "HDFC0001234", bankName: "HDFC Bank", branch: "TEST ROAD", confidence: { account: "high" as const } };
describe("confidence-aware bank confirmation", () => {
  it("copies strong scanned digits including leading zeros into confirmation", () => {
    expect(mergeBankScan(empty, fields, {}).values).toMatchObject({ account: "00123456789", confirmation: "00123456789", holder: fields.holder, ifsc: fields.ifsc, bankName: fields.bankName, branch: fields.branch });
  });
  it.each([undefined, "review" as const])("copies readable digits for review regardless of score %s", confidence => {
    expect(scanToForm({ ...fields, confidence: { account: confidence } }).confirmation).toBe(fields.account);
    if (confidence === "review") expect(mergeBankScan(empty, { ...fields, confidence: { account: confidence } }, {}).review).toContain("account");
  });
  it("keeps conflicting/absent account evidence out of confirmation", () => {
    expect(mergeBankScan(empty, { ...fields, account: "", confidence: { account: "review" } }, {}).values.confirmation).toBe("");
  });
  it("never copies invalid account characters even with a high-confidence label", () => {
    expect(scanToForm({ ...fields, account: "001234O6789" }).confirmation).toBe("");
  });
  it("preserves every manually edited field, including deliberately empty values", () => {
    const edited = { holder: true, account: true, confirmation: true, ifsc: true, bankName: true, branch: true };
    expect(mergeBankScan(empty, fields, edited).values).toEqual(empty);
  });
  it("does not fill confirmation for a manually edited matching account", () => {
    expect(mergeBankScan({ ...empty, account: fields.account }, fields, { account: true }).values.confirmation).toBe("");
  });
  it("does not erase a manual confirmation typed during scanning", () => {
    expect(mergeBankScan({ ...empty, confirmation: "00123456788" }, fields, { confirmation: true }).values.confirmation).toBe("00123456788");
  });
  it("allows another scan to replace untouched auto-filled values", () => {
    const old = mergeBankScan(empty, fields, {}).values;
    expect(mergeBankScan(old, { ...fields, account: "00123456788" }, {}).values).toMatchObject({ account: "00123456788", confirmation: "00123456788" });
  });
  it("clears absent old automatic fields when a different partial document is scanned", () => {
    const old = mergeBankScan(empty, fields, {}).values;
    const next = mergeBankScan(old, { holder: "", account: "", ifsc: "SBIN0004321", bankName: "State Bank of India" }, {}).values;
    expect(next.account).toBe(""); expect(next.confirmation).toBe(""); expect(next.holder).toBe("");
  });
  it("clears old automatic values after unreadable extraction but retains deliberate edits", () => {
    const old = mergeBankScan(empty, fields, {}).values;
    const next = mergeBankScan(old, { holder: "", account: "", ifsc: "", bankName: "" }, { holder: true }).values;
    expect(next.holder).toBe(fields.holder); expect(next.account).toBe(""); expect(next.confirmation).toBe("");
  });
  it("retains uncertain nonempty fields as review evidence", () => {
    expect(mergeBankScan(empty, { ...fields, confidence: { holder: "review", account: "high" } }, {}).review).toContain("holder");
  });
});