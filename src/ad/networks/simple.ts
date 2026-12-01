import type { AdNetworkId, AdPort } from "../../types";
import { createOnce } from "../cta";

export function createApiAdapter(id: AdNetworkId, open: () => void): AdPort {
  const pauseListeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();
  const openStore = createOnce(open);

  return {
    id,
    ready: Promise.resolve(),
    isViewable: () => Boolean(globalThis.document && !document.hidden),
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
      pauseListeners.clear();
      resumeListeners.clear();
    },
  };
}
