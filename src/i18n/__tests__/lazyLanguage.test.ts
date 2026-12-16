import { describe, expect, it, vi } from "vitest";

describe("languages load on demand", () => {
  it("English is ready at once; Hindi and Telugu texts arrive when selected and stay loaded", async () => {
    vi.resetModules();
    localStorage.setItem("language", "en");
    const { default: i18n, ensureWorkerLanguage } = await import("@/i18n/config");
    expect(i18n.t("nav.home")).toBe("Home");
    expect(i18n.hasResourceBundle("hi", "translation")).toBe(false);
    expect(i18n.hasResourceBundle("te", "translation")).toBe(false);
    await i18n.changeLanguage("hi");
    expect(i18n.language).toBe("hi");
    expect(i18n.t("nav.home")).toBe("होम");
    expect(i18n.t("worker.Call_Support")).toBe("सहायता के लिए कॉल करें");
    expect(i18n.hasResourceBundle("te", "translation")).toBe(false);
    await i18n.changeLanguage("te");
    expect(i18n.t("nav.home")).not.toBe("Home");
    expect(i18n.t("worker.Call_Support")).toBe("సహాయం కోసం కాల్ చేయండి");
    await i18n.changeLanguage("en");
    expect(i18n.t("nav.home")).toBe("Home");
    expect(await ensureWorkerLanguage("hi")).toBe(true);
    expect(i18n.t("nav.home", { lng: "hi" })).toBe("होम");
    expect(localStorage.getItem("language")).toBe("en");
  });

  it("a saved Hindi choice is restored with its texts before the first screen", async () => {
    vi.resetModules();
    localStorage.setItem("language", "hi");
    const { default: i18n, restoreWorkerLanguage } = await import("@/i18n/config");
    expect(i18n.language).toBe("hi");
    await restoreWorkerLanguage();
    expect(i18n.t("nav.home")).toBe("होम");
    expect(i18n.hasResourceBundle("te", "translation")).toBe(false);
  });

  it("texts registered by other modules for a language survive its later loading", async () => {
    vi.resetModules();
    localStorage.setItem("language", "en");
    const { default: i18n } = await import("@/i18n/config");
    i18n.addResourceBundle("hi", "translation", { worker: { Late_Test_Key: "पहले से" } }, true, true);
    await i18n.changeLanguage("hi");
    expect(i18n.t("worker.Late_Test_Key")).toBe("पहले से");
    expect(i18n.t("nav.home")).toBe("होम");
  });
});
