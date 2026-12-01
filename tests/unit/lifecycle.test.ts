import { afterEach, describe, expect, it, vi } from "vitest";
import { createLifecycle } from "../../src/ad/lifecycle";
import type { AdPort } from "../../src/types";

function fakeAd(): { ad: AdPort; pause: () => void; resume: () => void } {
  const pause = new Set<() => void>();
  const resume = new Set<() => void>();
  const ad: AdPort = {
    id: "preview",
    ready: Promise.resolve(),
    isViewable: () => true,
    openStore: () => {},
    onPause(listener) {
      pause.add(listener);
      return () => pause.delete(listener);
    },
    onResume(listener) {
      resume.add(listener);
      return () => resume.delete(listener);
    },
    dispose() {
      pause.clear();
      resume.clear();
    },
  };
  return {
    ad,
    pause: () => {
      for (const listener of pause) {
        listener();
      }
    },
    resume: () => {
      for (const listener of resume) {
        listener();
      }
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createLifecycle", () => {
  it("pauses only while at least one hold exists", () => {
    let visibility: (() => void) | undefined;
    const doc = {
      hidden: false,
      addEventListener: (type: string, listener: () => void) => {
        if (type === "visibilitychange") {
          visibility = listener;
        }
      },
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("document", doc);
    const { ad, pause, resume } = fakeAd();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const lifecycle = createLifecycle(ad, { pause: onPause, resume: onResume });

    pause();
    expect(onPause).toHaveBeenCalledTimes(1);

    doc.hidden = true;
    visibility?.();
    expect(onPause).toHaveBeenCalledTimes(1);

    resume();
    expect(onResume).not.toHaveBeenCalled();

    doc.hidden = false;
    visibility?.();
    expect(onResume).toHaveBeenCalledTimes(1);

    lifecycle.dispose();
    expect(doc.removeEventListener).toHaveBeenCalledWith("visibilitychange", visibility);
  });
});
