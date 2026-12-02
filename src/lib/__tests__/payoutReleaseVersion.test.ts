import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CURRENT_VERSION_CODE, CURRENT_VERSION_NAME } from "@/config/version";

describe("requested Android release candidate", () => {
  it("prepares 10.0.07 consistently without claiming Play upload eligibility", () => {
    const gradle = readFileSync("android/app/build.gradle", "utf8");
    expect(CURRENT_VERSION_NAME).toBe("10.0.07");
    expect(gradle.match(/versionName "([^"]+)"/)?.[1]).toBe(CURRENT_VERSION_NAME);
    expect(Number(gradle.match(/versionCode (\d+)/)?.[1])).toBe(CURRENT_VERSION_CODE);
    expect(CURRENT_VERSION_CODE).toBeGreaterThan(106);
  });
});