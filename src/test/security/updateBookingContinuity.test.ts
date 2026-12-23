import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("update recommendation never authorizes native work", () => {
  it("native update preflight has no network or Play lookup and never blocks Accept", () => {
    const source = readFileSync("android/app/src/main/java/app/didisnow/worker/MandatoryUpdateGate.kt", "utf8");
    const required = source.slice(source.indexOf("fun required"), source.indexOf("fun message"));
    expect(required).toContain("return false");
    expect(required).not.toMatch(/HttpURLConnection|Tasks\.await|openConnection|requiresUpdate\(/);
  });
});