import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useTranslation } from "react-i18next";
import { createElement } from "react";

function resetLanguageModules() {
  vi.resetModules();
  vi.doMock("i18next", async original => {
    const actual = await original<typeof import("i18next")>();
    return { ...actual, default: actual.createInstance() };
  });
}

describe("languages load on demand", () => {
  it("English is ready at once; Hindi and Telugu texts arrive when selected and stay loaded", async () => {
    resetLanguageModules();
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
    resetLanguageModules();
    localStorage.setItem("language", "hi");
    const { default: i18n, restoreWorkerLanguage } = await import("@/i18n/config");
    expect(i18n.language).toBe("hi");
    await restoreWorkerLanguage();
    expect(i18n.t("nav.home")).toBe("होम");
    expect(i18n.hasResourceBundle("te", "translation")).toBe(false);
  });

  it("rerenders subscribed screens after restoring a saved lazy language", async () => {
    resetLanguageModules();
    localStorage.setItem("language", "hi");
    const { default: i18n, restoreWorkerLanguage } = await import("@/i18n/config");
    function Probe() {
      const { t } = useTranslation();
      return createElement("span", null, t("nav.home"));
    }
    render(createElement(Probe));
    expect(screen.getByText("Home")).toBeInTheDocument();
    await act(() => restoreWorkerLanguage());
    expect(await screen.findByText("होम")).toBeInTheDocument();
    expect(i18n.language).toBe("hi");
  });

  it("texts registered by other modules for a language survive its later loading", async () => {
    resetLanguageModules();
    localStorage.setItem("language", "en");
    const { default: i18n } = await import("@/i18n/config");
    i18n.addResourceBundle("hi", "translation", { worker: { Late_Test_Key: "पहले से" } }, true, true);
    await i18n.changeLanguage("hi");
    expect(i18n.t("worker.Late_Test_Key")).toBe("पहले से");
    expect(i18n.t("nav.home")).toBe("होम");
  });
  it("restores selected bank-screen language when startup left only partial resources", async () => {
    resetLanguageModules(); localStorage.setItem("language", "hi");
    const { default: i18n, restoreWorkerLanguage } = await import("@/i18n/config");
    await restoreWorkerLanguage();
    i18n.removeResourceBundle("hi", "translation");
    i18n.addResourceBundle("hi", "translation", { worker: { Startup_Only: "पहले से" } }, true, true);
    await restoreWorkerLanguage();
    expect(i18n.language).toBe("hi");
    expect(i18n.t("worker.Instant_Verification")).toBe("तुरंत जाँच");
    expect(i18n.t("worker.Startup_Only")).toBe("पहले से");
  });

});
