import type { AdPort } from "../../types";
import { createApiAdapter } from "./simple";

export function createTikTokAdapter(): AdPort {
  return createApiAdapter("tiktok", () => {
    const openAppStore = globalThis.window?.openAppStore;
    if (openAppStore) {
      openAppStore();
    } else {
      console.warn("[ad] TikTok openAppStore is unavailable");
    }
  });
}
