/// <reference types="vite/client" />

/**
 * Build-time package target, injected by vite.config.js (`define`).
 *
 * - `"single"` — self-contained single-file HTML (Meta / Unity / AppLovin):
 *   network asset fallbacks are tree-shaken out; assets come from `#ad-car-data`
 *   / `#ad-atlas-data` embedded blocks.
 * - `"zip"` — ZIP package with external assets (Google / TikTok / preview):
 *   network `fetch`/`TextureLoader` fallbacks are kept.
 * - `"dev"` — `vite dev` / `vite preview`: network fallbacks are kept.
 */
declare const __AD_PACKAGE__: "single" | "zip" | "dev";

/**
 * Build-time ad network, injected by vite.config.js (`define`).
 *
 * `src/ad/bridge.ts` switches on this *literal* so Rollup can remove every
 * adapter branch that cannot match for the current build; unused adapters are
 * not shipped.
 *
 * - `"google"` — `ExitApi.exit()` (Google HTML5).
 * - `"meta"` — `FbPlayableAd.onCTAClick()`; no MRAID / other-network code.
 * - `"tiktok"` — `window.openAppStore()` (TikTok SDK).
 * - `"mraid"` / `"unity"` / `"applovin"` — `mraid.open(CTA_URL)`; MRAID injected by network.
 * - `"preview"` — dev/preview only.
 *
 * `vite serve` -> `"preview"`; `vite build` -> `process.env.VITE_AD_NETWORK ?? "preview"`.
 */
declare const __AD_NETWORK__:
  | "google"
  | "meta"
  | "tiktok"
  | "mraid"
  | "unity"
  | "applovin"
  | "preview";
