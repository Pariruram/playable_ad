import type { AdPort } from "../../types";
import { createApiAdapter } from "./simple";

export function createMetaAdapter(): AdPort {
  return createApiAdapter("meta", () => {
    const playable = globalThis.window?.FbPlayableAd;
    if (playable) {
      playable.onCTAClick();
    } else {
      console.warn("[ad] FbPlayableAd is unavailable");
    }
  });
}
