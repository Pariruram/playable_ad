import type { AdPort } from "../../types";
import { createOnce } from "../cta";
import type { MraidApi } from "../globals";

export function createMraidAdapter(ctaUrl: string): AdPort {
  const pauseListeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();
  let readyResolve: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  const api = (): MraidApi | undefined => globalThis.window?.mraid;
  const emitPause = () => {
    for (const listener of pauseListeners) {
      listener();
    }
  };
  const emitResume = () => {
    for (const listener of resumeListeners) {
      listener();
    }
  };
  const syncViewable = (viewable: boolean) => {
    if (viewable) {
      emitResume();
    } else {
      emitPause();
    }
  };

  const onReady = (): void => {
    if (!readyResolve) {
      return;
    }
    readyResolve();
    readyResolve = undefined;
    const current = api();
    if (current) {
      syncViewable(current.isViewable());
    }
  };
  const onViewableChange = (value?: unknown): void => {
    syncViewable(value === true);
  };
  const onStateChange = (value?: unknown): void => {
    const state = String(value);
    if (state === "hidden" || state === "expanded") {
      emitPause();
    } else if (state === "default") {
      syncViewable(Boolean(api()?.isViewable()));
    }
  };

  const current = api();
  if (current) {
    current.addEventListener("ready", onReady);
    current.addEventListener("viewableChange", onViewableChange);
    current.addEventListener("stateChange", onStateChange);
    if (current.getState() !== "loading") {
      onReady();
    }
  } else {
    onReady();
  }

  const openStore = createOnce(() => {
    if (!api()) {
      console.warn("[ad] MRAID is unavailable");
      return;
    }
    if (!ctaUrl || ctaUrl === "#") {
      console.warn("[ad] MRAID CTA_URL is not configured");
      return;
    }
    try {
      // `mraid.open(CTA_URL)`; `mraid` is injected by the network on `window`.
      // Call through `window.mraid.open` so `mraid.open` isn't renamed by minification.
      globalThis.window!.mraid!.open(ctaUrl);
    } catch (error) {
      console.warn("[ad] MRAID open failed", error);
    }
  });

  return {
    id: "mraid",
    ready,
    isViewable: () => api()?.isViewable() ?? true,
    openStore,
    onPause(listener) {
      pauseListeners.add(listener);
      return () => pauseListeners.delete(listener);
    },
    onResume(listener) {
      resumeListeners.add(listener);
      return () => resumeListeners.delete(listener);
    },
    dispose() {
      const mraid = api();
      if (mraid) {
        mraid.removeEventListener("ready", onReady);
        mraid.removeEventListener("viewableChange", onViewableChange);
        mraid.removeEventListener("stateChange", onStateChange);
      }
      pauseListeners.clear();
      resumeListeners.clear();
      readyResolve = undefined;
    },
  };
}
