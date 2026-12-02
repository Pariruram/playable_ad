import { afterEach, describe, expect, it, vi } from "vitest";
import { createAdBridge } from "../../src/ad/bridge";
import { createGoogleAdapter } from "../../src/ad/networks/google";
import { createMetaAdapter } from "../../src/ad/networks/meta";
import { createTikTokAdapter } from "../../src/ad/networks/tiktok";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("network adapters", () => {
  it("Google calls ExitApi.exit once", () => {
    const exit = vi.fn();
    vi.stubGlobal("window", { ExitApi: { exit } });
    vi.stubGlobal("document", { hidden: false });
    const adapter = createGoogleAdapter();
    adapter.openStore();
    adapter.openStore();
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("Meta calls FbPlayableAd.onCTAClick once", () => {
    const onCTAClick = vi.fn();
    vi.stubGlobal("window", { FbPlayableAd: { onCTAClick } });
    vi.stubGlobal("document", { hidden: false });
    const adapter = createMetaAdapter();
    adapter.openStore();
    adapter.openStore();
    expect(onCTAClick).toHaveBeenCalledTimes(1);
  });

  it("TikTok calls openAppStore once", () => {
    const openAppStore = vi.fn();
    vi.stubGlobal("window", { openAppStore });
    vi.stubGlobal("document", { hidden: false });
    const adapter = createTikTokAdapter();
    adapter.openStore();
    adapter.openStore();
    expect(openAppStore).toHaveBeenCalledTimes(1);
  });

  it("createAdBridge selects the compile-time __AD_NETWORK__ adapter (no runtime network arg)", () => {
    // vitest defines __AD_NETWORK__ === "preview"; selection is compile-time, not a parameter.
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { hidden: false });
    const adapter = createAdBridge("#");
    expect(adapter.id).toBe("preview");
  });

  it("does not throw when the network API is missing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", { hidden: false });
    const adapter = createGoogleAdapter();
    expect(() => adapter.openStore()).not.toThrow();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
