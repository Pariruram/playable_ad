import type { AdPort } from "../../types";
import { createOnce } from "../cta";

export function createPreviewAdapter(ctaUrl: string): AdPort {
  const pauseListeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();

  const openStore = createOnce(() => {
    if (ctaUrl && ctaUrl !== "#") {
      window.open(ctaUrl, "_blank", "noopener,noreferrer");
    } else {
      console.warn("[ad] preview CTA has no CTA_URL");
    }
  });

  return {
    id: "preview",
    ready: Promise.resolve(),
    isViewable: () => !document.hidden,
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
