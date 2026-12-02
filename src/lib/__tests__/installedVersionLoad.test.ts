import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ platform: "android", info: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => mocks.platform, isNativePlatform: () => mocks.platform !== "web" } }));
vi.mock("@capacitor/app", () => ({ App: { getInfo: mocks.info } }));
import { getInstalledVersionSync, loadInstalledVersion } from "../installedVersion";
beforeEach(() => { mocks.platform = "android"; mocks.info.mockReset(); });
describe("native installed-version reporting", () => {
  it("reads the actual native build rather than the newer bundled source constant", async () => {
    mocks.info.mockResolvedValue({ version: "10.0.06", build: "106" });
    expect(await loadInstalledVersion(true)).toMatchObject({ version: "10.0.06", build: 106, source: "native" });
  });
  it("a failed refresh never keeps a previous device build or guesses a source build", async () => {
    mocks.info.mockResolvedValueOnce({ version: "10.0.06", build: "106" }).mockRejectedValueOnce(new Error("bridge error"));
    await loadInstalledVersion(true);
    expect(await loadInstalledVersion(true)).toMatchObject({ build: null, source: "unknown" });
    expect(getInstalledVersionSync().build).toBeNull();
  });
  it("an older delayed native lookup cannot overwrite a newer installed-build reading", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.info.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce({ version: "10.0.07", build: "107" });
    const first = loadInstalledVersion(true);
    await vi.waitFor(() => expect(mocks.info).toHaveBeenCalledOnce());
    await loadInstalledVersion(true);
    finish({ version: "10.0.06", build: "106" }); await first;
    expect(getInstalledVersionSync().build).toBe(107);
  });
  it("configured iOS uses its native integer build", async () => {
    mocks.platform = "ios"; mocks.info.mockResolvedValue({ version: "10.0.06", build: "106" });
    expect(await loadInstalledVersion(true)).toMatchObject({ build: 106, platform: "ios", source: "native" });
  });
});