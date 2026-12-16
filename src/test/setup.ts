import "@testing-library/jest-dom";

// Node-environment suites (offline SQL tests) have no window.
if (typeof window !== "undefined") Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// The app reads Hindi/Telugu texts on demand; tests get every language up front.
if (typeof window !== "undefined") {
  const w = window as unknown as { Capacitor?: unknown };
  const hadBridge = "Capacitor" in w;
  const { loadAllWorkerLanguages } = await import("@/i18n/config");
  await loadAllWorkerLanguages();
  // Loading the language module must not leave a native-bridge global behind for tests that fake one.
  if (!hadBridge) delete w.Capacitor;
}
