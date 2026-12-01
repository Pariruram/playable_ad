import { afterEach, describe, expect, it, vi } from "vitest";
import { createMraidAdapter } from "../../src/ad/networks/mraid";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MRAID adapter", () => {
  it("opens the store once and follows viewability", () => {
    const open = vi.fn();
    const listeners = new Map<string, (value?: unknown) => void>();
    const mraid = {
      getState: () => "default" as const,
      isViewable: () => true,
      open,
      addEventListener: (event: string, listener: (value?: unknown) => void) => {
        listeners.set(event, listener);
      },
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("window", { mraid });
    vi.stubGlobal("document", { hidden: false });

    const adapter = createMraidAdapter("https://example.test/app");
    const onPause = vi.fn();
    const onResume = vi.fn();
    adapter.onPause(onPause);
    adapter.onResume(onResume);

    expect(adapter.isViewable()).toBe(true);
    listeners.get("viewableChange")?.(false);
    expect(onPause).toHaveBeenCalledTimes(1);
    listeners.get("viewableChange")?.(true);
    expect(onResume).toHaveBeenCalledTimes(1);

    adapter.openStore();
    adapter.openStore();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("https://example.test/app");
  });

  it("does not open without a configured URL", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const open = vi.fn();
    vi.stubGlobal("window", {
      mraid: {
        getState: () => "default" as const,
        isViewable: () => true,
        open,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    vi.stubGlobal("document", { hidden: false });

    const adapter = createMraidAdapter("#");
    adapter.openStore();
    expect(open).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
