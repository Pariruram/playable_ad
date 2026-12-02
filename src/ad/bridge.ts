import type { AdPort } from "../types";
import { createGoogleAdapter } from "./networks/google";
import { createMetaAdapter } from "./networks/meta";
import { createMraidAdapter } from "./networks/mraid";
import { createPreviewAdapter } from "./networks/preview";
import { createTikTokAdapter } from "./networks/tiktok";

/**
 * Adapter selection is compile-time.
 *
 * `__AD_NETWORK__` is a Vite `define` *literal* (`vite.config.js`, from
 * `VITE_AD_NETWORK`; `vite serve` -> `"preview"`). Switching on the literal
 * lets Rollup dead-code-eliminate every adapter branch that cannot match, so
 * a per-network build ships only the one adapter. There is no runtime
 * `network` argument.
 *
 * - `google` -> `createGoogleAdapter` (`ExitApi.exit()`)
 * - `meta` -> `createMetaAdapter` (`FbPlayableAd.onCTAClick()`); no MRAID/other-network code
 * - `tiktok` -> `createTikTokAdapter` (`window.openAppStore()`)
 * - `mraid` / `unity` / `applovin` -> `createMraidAdapter` (`mraid.open(ctaUrl)`;
 *   MRAID injected by the network, no SDK script)
 * - `preview` -> `createPreviewAdapter` (dev/preview only)
 */
export function createAdBridge(ctaUrl: string): AdPort {
  switch (__AD_NETWORK__) {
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
