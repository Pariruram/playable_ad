import type { AdNetworkId, AdPort } from "../types";
import { createGoogleAdapter } from "./networks/google";
import { createMetaAdapter } from "./networks/meta";
import { createMraidAdapter } from "./networks/mraid";
import { createPreviewAdapter } from "./networks/preview";
import { createTikTokAdapter } from "./networks/tiktok";

export function createAdBridge(network: AdNetworkId, ctaUrl: string): AdPort {
  switch (network) {
    case "google":
      return createGoogleAdapter();
    case "meta":
      return createMetaAdapter();
    case "tiktok":
      return createTikTokAdapter();
    case "mraid":
    case "unity":
    case "applovin":
      // Unity Ads / AppLovin inject MRAID; CTA goes through `mraid.open(CTA_URL)`.
      return createMraidAdapter(ctaUrl);
    case "preview":
      return createPreviewAdapter(ctaUrl);
  }
}
