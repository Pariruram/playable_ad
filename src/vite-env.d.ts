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
