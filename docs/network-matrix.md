# Network matrix

Per-network packaging, CTA, MRAID, orientation, current artifact, size, and external allowlist for the three.js WebGL
playable. Source of truth in code: `scripts/build-ad.mjs`, `scripts/audit-playable.mjs`, `src/ad/*`, `src/types.ts`;
`plan.md` §4/§5; verified in [`stage-5-verification.md`](stage-5-verification.md). Build with `npm run build:all`
(`node scripts/build-ad.mjs --network=all`), single network with `npm run build:ad -- --network=<n>`, then
`npm run audit:ad`. `dist/` is gitignored; artifacts are rebuilt, not committed. **CTA_URL policy: TBD; MRAID build
fails without a real URL; other networks use campaign URL** (details below and in root `README.md`).

## Per-network

| Network | Package | Size cap | CTA (once) | MRAID | Orientation | Current artifact | Current size |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Google Ads** (`google`) | **ZIP**, `index.html` at root (`fflate`, deterministic); also emits self-contained HTML alongside; **explicit `<svg>…</svg>` closing tags, no self-closing SVG** | 5 MB compressed; **≤512 files**; HTML ≤5 MB | **`ExitApi.exit()`** via `window.ExitApi`; allowlisted `exitapi.js` `<script>` in `<head>` | no | responsive portrait + landscape; `<meta name="ad.orientation" content="portrait,landscape">`; **`ad.orientation`** meta required by audit | `dist/ad/google.zip` (+ `dist/ad/google/index.html`) | **935,800 B** ZIP; **1 file** |
| **Meta** (`meta`) | **single self-contained HTML**; inline app JS+CSS; embedded `#ad-car-data` base64 GLB; embedded `#ad-atlas-data` base64 **lossless WebP** (`image/webp`); `#ad-*` data blocks before app module; no `modulepreload`; UTF-8 | target **≤1.8 MB** (1,887,436.8 B); hard 2 MB; **build hard-stop exits 1 if total >1.8 MB**; audit `metaTarget`/`metaHard` | **`FbPlayableAd.onCTAClick()`** via `window.FbPlayableAd` | **forbidden**; no `mraid`, no `mraid.js`, no other-network APIs (tree-shaken) | responsive portrait + landscape; `ad.orientation` `portrait,landscape` | `dist/ad/meta/index.html` | **1,772,554 B** (≤1.8 MB) |
| **TikTok** (`tiktok`) | **ZIP** + **`config.json` at root** `{"Playable_orientation":0}` (`Playable_orientation=0`); TikTok SDK `<script>` **before app module**; embedded base64 **PNG** atlas; `index.html` at root | **<5 MB compressed**; `config.json` present + correct | **`window.openAppStore()`** via TikTok SDK | no | `Playable_orientation=0` in `config.json` + `ad.orientation`; responsive | `dist/ad/tiktok.zip` (+ `dist/ad/tiktok/index.html`, `config.json`) | **935,921 B** ZIP; **2 files** |
| **Unity Ads** (`unity`, MRAID) | **single self-contained HTML**; MRAID **3.0 injected by network**; **no SDK script**; no `mraid.js` shipped; embedded PNG atlas | **<5 MB** | **`mraid.open(CTA_URL)`** once; `mraid` read only `isViewable`/`getState` + `add/removeEventListener` (`ready`, `viewableChange`, `stateChange`) for lifecycle | **3.0 injected**; network provides `mraid` on `window`; missing `mraid` → no-op warning | **portrait + landscape** responsive; `ad.orientation` `portrait,landscape` | `dist/ad/unity/index.html` | **not produced until `CTA_URL`**; skipped by `build:all`; ≤5 MB |
| **AppLovin** (`applovin`, MRAID) | **single self-contained HTML**; MRAID **2.0 injected by network**; **no SDK script**; no `mraid.js`; embedded PNG atlas | **≤5 MB** | **`mraid.open(CTA_URL)`** once; lifecycle as Unity | **2.0 injected**; no shipped SDK | **portrait + landscape** responsive; `ad.orientation` `portrait,landscape` | `dist/ad/applovin/index.html` | **not produced until `CTA_URL`**; skipped by `build:all`; ≤5 MB |
| **preview** (`preview`, QA only; not a network submission) | single self-contained HTML; no network SDK; PNG atlas | ≤5 MB (audit); n/a QA | preview-only `window.open(CTA_URL)` when set; no-op `#` + warning otherwise; CTA once | no | responsive portrait + landscape; `ad.orientation` | `dist/ad/preview/index.html` | **1,830,149 B** |

**MRAID skipped until `CTA_URL`.** `npm run build:all` includes Unity/AppLovin but **skips MRAID with a clear message**
(`[unity] SKIPPED (MRAID): no CTA...`, `[applovin] SKIPPED (MRAID)...`) when no CTA is supplied; **no MRAID artifact in
this record**. `npm run audit:ad` audits whatever is in `dist/ad/` (clean it for a fresh count); no real network
previews are claimed. Current artifact sizes above are the given measured outputs of `npm run build:all`
(`dist/ad/report.json`, gitignored; not re-measured here).

## CTA URL policy (`CTA_URL`)

- **TBD.** CTA destination value is **not decided**, **not committed**, **never invented**; no real store URL in repo;
  `.env` ignored. No analytics; one CTA; CTA after interaction; first gameplay tap never opens store; no replay; end
  card = mute + CTA only; **no `window.open` in production networks**.
- **MRAID (Unity/AppLovin): build fails without a real URL.** `npm run build:ad --network=unity|applovin` **exits 1**
  unless `CTA_URL` is real (non-empty, not `#`): `--cta=<url>` or `VITE_CTA_URL=<url>`; implemented check `ctaIsMissing`;
  `mraid.open(CTA_URL)`. `npm run build:all` **skips MRAID** when no CTA. Runtime no-op warning if no real URL compiled
  in; blocked/missing `mraid` → warning, no crash; CTA still at most once (`createOnce`).
- **Other networks use campaign URL.** Non-MRAID networks trigger CTA **once** via network SDK; CTA **campaign URL**
  comes from the ad network's campaign configuration (Google Ads / Meta / TikTok); not a hardcoded store URL; `#`
  placeholder allowed for Google/Meta/TikTok/preview; **Google `ExitApi.exit()`, Meta `FbPlayableAd.onCTAClick()`,
  TikTok `window.openAppStore()`**; preview `window.open` fallback only. `CTA_URL` conceptually one value
  (`mraid.open(CTA_URL)`; `plan.md`); implementation flag `--cta`, env `VITE_CTA_URL`, runtime `VITE_CTA_URL`
  (`AD.ctaUrl`, default `#`); `#` allowed non-MRAID, rejected MRAID.
- **Adapter selection compile-time** `__AD_NETWORK__`; unselected adapters tree-shaken; verified no cross-network APIs
  (`docs/stage-5-verification.md`). No `window.__ad` in release.

## External allowlist

**No external requests** except the network SDKs below (and nothing else). No external `<script src>`, no external
`<link href>`, no external asset URLs (`http(s)`); no analytics/beacons;
no fonts/images/audio fetched at runtime. Assets are inlined (`#ad-car-data`, `#ad-atlas-data`, in-GLB textures →
`blob:`/`data:`, embedded atlas); ZIP assets relative; **zero app-level `fetch`** in `single` packages
(`npm run check:single-no-fetch`; `__AD_PACKAGE__="single"` tree-shakes `src/core/assets.ts` / `src/stages/wash/atlas.ts`
fallbacks; three.js internal `fetch(` strings inside three itself remain but are not app network calls; runtime verified
**zero http(s) requests after load**). Audited checks `scriptSrc`, `linkHref`, `noExternalAssetUrls`, `networkSdk`,
`forbiddenApis`. E2E asserts no `http(s)` after load. **External `<script src>` allowlist (only):**

| URL | Network | Placement |
| --- | --- | --- |
| `https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js` | Google `google` | `<script>` in `<head>` |
| `https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js` | TikTok `tiktok` | `<script>` before app module |
| `mraid.js` (network-injected, **not shipped**; no `src=`) | Unity `mraid` / AppLovin | injected by network; `mraid.open` only; not in allowlist as shipped file |

**Namespace allowlist (not network requests):** XML namespaces `http(s)://www.w3.org/…` (SVG / XHTML / `xlink`), per
audit `allowlist`. Nothing else.

## Universal compliance (all networks; enforced by `scripts/audit-playable.mjs`, `npm run audit:ad`)

- **No external requests** except allowlisted network SDKs; relative assets; single/ZIP self-contained.
- **No `localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`** (incl. E2E no-writes check); no `eval`;
  no `new Function`; **no source maps**; no `window.__ad`/dev hooks in release; no `window.open` in production networks.
- **No autoplay sound**; audio only after first user gesture; mute; suspend/resume on background + MRAID viewable;
  lifecycle pause/resume (`visibilitychange`, MRAID `ready`/`viewableChange`/`stateChange`; `hidden`/`expanded` pause;
  `default`+viewable resume); blocked SDK safe.
- **CTA exactly once** after interaction; `createOnce`; CTA-once per network verified (`ctaCallCount=1`); no replay;
  first tap ≠ store; no `window.open` prod.
- **UTF-8** (`<meta charset="utf-8">`); `<!doctype html>`; `<html …>`; explicit `<body>…</body>`; `ad.orientation`;
  balanced `<script>`; no `</script` inside inline JS (`\/` escape); `node --check` inline app; invalid output hard-stop;
  no injected `mraid.js`; `index.html` at ZIP root; `config.json` TikTok.
- **Orientation responsive portrait + landscape in one build**; no letterbox-only; `reduced-motion`; `viewport-fit=cover`.
- **RU only**; `text/ru.json`; no other languages; no `<html lang>` content change beyond `ru`.
- **Deterministic builds**; `dist/ad/report.json`; non-zero exit on FAIL; Meta hard-stop; `#` allowed non-MRAID only;
  no `CTA_URL` invented; `.env` ignored; no secrets in artifacts.

## Audit output

`npm run audit:ad` → `dist/ad/report.json`; `networks[]` + `summary { total, passed, failed }`; per-check `PASS/FAIL`;
`--fixture=<html> [--network=<n>]` audits one file (broken fixture **fails**, exit 1); `auditHtml` exported. Checks
(see `docs/stage-5-verification.md` per-check list): `sizeTarget`, `sizeCap`, `zipSizeCap`, `zipFileCount`,
`zipReadable`, `zipIndexHtml`, `doctype`, `htmlTag`, `bodyTag`, `utf8`, `adOrientation`, `noSourceMaps`,
`zipNoSourceMaps`, `scriptSrc`, `linkHref`, `noExternalAssetUrls`, `forbiddenApis`, `networkSdk`, `cta`,
`googleExplicitSvgClosing`, `zip:tiktokConfig`, `zip:*` + `zip:html:*`. **Budgets:** Meta 1.8 MB target / 2 MB hard;
other single ≤5 MB; ZIP ≤5 MB; ≤512 files; `BUDGETS` in `src/config.ts`; `plan.md` §5 (Meta ≤1.8 MB met; JS-minified
≤600 KB known gap not hidden; whole-file Meta budget enforced; no device timing claimed; see
`docs/stage-5-verification.md` known gaps).

## Real-network QA (not claimed here)

`CTA_URL` TBD; no real store CTA; **not** run in Google Ad Preview, Meta Playable Preview, TikTok Ads Manager, Unity
Ad Testing, AppLovin Playable Preview; no real device/WebView QA (Stage 7); no claimed FPS/first-frame ms; blocked-SDK,
real `mraid`, real MRAID lifecycle, CSP on real networks not exercised. Verify in network preview tools before launch
with a real `CTA_URL` for MRAID. Unit + Playwright E2E cover built Meta artifact (`npm run test:e2e` after
`npm run build:all`); `docs/stage-5-verification.md`.
