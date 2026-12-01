import type { AdPort } from "../types";

export interface LifecycleHandlers {
  pause(): void;
  resume(): void;
}

export interface Lifecycle {
  dispose(): void;
}

export function createLifecycle(ad: AdPort, handlers: LifecycleHandlers): Lifecycle {
  const holds = new Set<string>();

  const hold = (reason: string) => {
    const wasEmpty = holds.size === 0;
    holds.add(reason);
    if (wasEmpty) {
      handlers.pause();
    }
  };
  const release = (reason: string) => {
    if (!holds.has(reason)) {
      return;
    }
    holds.delete(reason);
    if (holds.size === 0) {
      handlers.resume();
    }
  };

  const offPause = ad.onPause(() => hold("ad"));
  const offResume = ad.onResume(() => release("ad"));
  const onVisibility = () => {
    if (document.hidden) {
      hold("document");
    } else {
      release("document");
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  if (document.hidden) {
    hold("document");
  }
  if (!ad.isViewable()) {
    hold("ad");
  }

  return {
    dispose() {
      offPause();
      offResume();
      document.removeEventListener("visibilitychange", onVisibility);
      holds.clear();
    },
  };
}
