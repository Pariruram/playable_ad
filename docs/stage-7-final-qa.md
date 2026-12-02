# Stage 7 final QA — automated gate (T7.1)

Date: 2026-12-02  
Stage: **7 of 7**, T7.1 **Automated final gate** (`task.md`; `plan.md` Stage 7)  
Previous: Stage 6 complete (`9e61e05`); stage-7 tasks `370b8d6`. Node **v22.14.0**, npm **10.9.2**, Windows checkout.

**T7.1 is complete.** Every command below was run in this checkout on 2026-12-02 and exited **0**; outputs were read.
This is a docs-only record: **no source, asset, or package changes**; build outputs under gitignored `dist/` /
`test-results/` are not committed; not pushed; no worktrees. Manual sign-off is **not** claimed — see
[Known manual items blocked on user](#known-manual-items-blocked-on-user-t74).

## Clean state

Before the gate, `dist/ad/` and `test-results/` were **deleted** (clean build), then rebuilt from scratch:

```powershell
Remove-Item dist\ad -Recurse -Force        # clean dist/ad
Remove-Item test-results -Recurse -Force   # clear prior E2E output
```

**No stale network artifacts.** After the run, `dist/ad/` contains only fresh outputs from this build:
`meta/`, `google/`, `tiktok/`, `preview/`, `google.zip`, `tiktok.zip`, `report.json`. The stale `dist/ad/unity`
artifact was removed earlier (Stage 7 base); **no `unity`/`applovin` artifact exists** in this record — MRAID is
**skipped** because `CTA_URL` is TBD. `dist/` and `test-results/` are gitignored; nothing under `dist/` is committed.

## Verification commands (all exit 0 on 2026-12-02)

```bash
npm run build:all      # node scripts/build-ad.mjs --network=all
npm run audit:ad       # node scripts/audit-playable.mjs
npm run format:check   # prettier --check src tests scripts
npm run check:all      # typecheck + test + lint + build:all + audit:ad
npm run test:e2e       # playwright test (production dist/ad/meta/index.html)
```

## Results

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `npm run build:all` | **0** | Builds Meta + Google + TikTok + preview from a clean `dist/ad`; **MRAID skipped**: `[unity] SKIPPED (MRAID): no CTA…`, `[applovin] SKIPPED (MRAID): no CTA…`; writes `dist/ad/report.json`; CTA `#`. |
| 2 | `npm run audit:ad` | **0** | **`networks: 4/4 passed`** (total 4, passed 4, failed 0): `google`, `meta`, `preview`, `tiktok`. |
| 3 | `npm run format:check` | **0** | `All matched files use Prettier code style!` (src/tests/scripts scope; docs are prettier-ignored). |
| 4 | `npm run check:all` | **0** | `tsc --noEmit` **typecheck**; **Vitest 12 test files / 60 tests passed**; `eslint .` **lint**; `build:all`; `audit:ad` **4/4**. |
| 5 | `npm run test:e2e` | **0** | **1 passed (1 test, ~2.1 min)** `production Meta playable: no network, full flow, CTA once`. |

### Unit tests (Vitest, inside `check:all`)

`npm run test` = `vitest run`. **Test Files 12 passed (12); Tests 60 passed (60)**; ~3.5 s; no browser/WebGL needed.
Files: `tests/unit/{adapters, atlas-embedded, atlas-webp, content, cta, embedded-no-network, fsm, lifecycle, model,
mraid, progress, quality}.test.ts`. (`npm run typecheck` `tsc --noEmit` strict and `npm run lint` `eslint .` also green.)

### `check:all` composition

`npm run check:all` = `npm run typecheck && npm run test && npm run lint && npm run build:all && npm run audit:ad`.
Green end-to-end: typecheck → **12/60** → lint → `build:all` → **audit 4/4**. (`npm run check:single-no-fetch` remains
green from Stage 5/6; not part of `check:all`.)

## Final artifact sizes (clean `npm run build:all`, measured bytes)

All artifacts **gitignored** under `dist/ad/`; sizes are **byte-accurate** measurements of the rebuilt files, matching
the build's own `size report` / `=== summary ===`. `dist/ad/report.json` (regenerated) records per-check results.

| Artifact | Path | Size | Cap | Audit |
| --- | --- | --- | --- | --- |
| **Meta** single self-contained HTML | `dist/ad/meta/index.html` | **1,772,554 B** (1,731.01 kB) | ≤1.8 MB (1,887,436.8 B; hard 2 MB 2,097,152 B); build hard-stops >1.8 MB | PASS `sizeTarget`+`sizeCap`; **≤1.8 MB met** |
| **Google** self-contained HTML | `dist/ad/google/index.html` | **1,830,701 B** (1,787.79 kB) | ≤5 MB (ZIP payload) | PASS |
| **Google** ZIP (1 file `index.html`) | `dist/ad/google.zip` | **935,800 B** (913.87 kB); **1 file** | ≤5 MB compressed; ≤512 files; `index.html` at root | PASS `zipSizeCap`/`zipFileCount`/`zipIndexHtml` |
| **TikTok** self-contained HTML | `dist/ad/tiktok/index.html` | **1,830,728 B** (1,787.82 kB) | inside <5 MB ZIP | PASS |
| **TikTok** ZIP (`index.html` + `config.json`) | `dist/ad/tiktok.zip` | **935,921 B** (913.99 kB); **2 files** | <5 MB compressed; `config.json` `{"Playable_orientation":0}` at root | PASS `zipSizeCap`/`zipFileCount`/`zip:tiktokConfig` |
| TikTok `config.json` | `dist/ad/tiktok/config.json` | 27 B | `Playable_orientation=0` | PASS |
| **preview** (QA only, not a network submission) | `dist/ad/preview/index.html` | **1,830,149 B** (1,787.25 kB) | ≤5 MB (audit) | PASS |
| **Unity / AppLovin MRAID** | `dist/ad/unity`, `dist/ad/applovin` | **not produced** | ≤5 MB when built | **SKIPPED** — no `CTA_URL` (`mraid.open(CTA_URL)` needs a real URL; empty and `#` rejected) |

### Build breakdown (from `npm run build:all` output)

Per network (Meta shown; per-network app-JS varies by a few hundred bytes due to adapter literals/minifier):

- **app JS minified** raw: Meta **774,572 B** / Google **774,987 B** / TikTok **774,999 B** / preview **774,528 B**;
  **app CSS inlined**: **9,207 B**; **HTML skeleton/other**: **2,582 B**.
- **embedded `#ad-car-data` base64 GLB**: **935,938 B** (raw GLB `public/models/coupe-game.glb` **701,908 B**, ≤800 KB;
  `KHR_mesh_quantization`, embedded textures; **no meshopt**).
- **embedded `#ad-atlas-data`**: Meta **base64 lossless WebP** `coupe-atlas.webp` raw **37,636 B** → **50,264 B**;
  Google/TikTok/preview **base64 PNG** `coupe-atlas.png` raw **80,868 B** → **107,904 B**; `#ad-atlas-data` before app module.
- **network SDK tag**: Meta/preview **0 B**; Google `exitapi.js` **93 B**; TikTok `playable-sdk.js` **108 B**.
- **CTA placeholder**: `CTA` `#` (non-MRAID allowed; not a real store URL); no `CTA_URL` invented; `.env` ignored.
- **Known carried gap (not hidden):** plan §5 "JS minified ≤600 KB" is **not** met (app JS ~775 KB), but the **binding
  Meta single-HTML ≤1.8 MB cap is met**; audit enforces artifact size, not a separate 600 KB JS gate
  (see `docs/stage-6-verification.md`, `docs/stage-5-verification.md`, `docs/network-matrix.md`).

## Compliance audit (`npm run audit:ad`, `dist/ad/report.json`)

**4/4 networks PASS** (`networks: 4/4 passed`, `total=4 passed=4 failed=0`): `google`, `meta`, `preview`, `tiktok`.
Non-zero exit on any FAIL; no real-network claim. Per-network checks executed (see `docs/stage-5-verification.md` for
the full per-check reference and `docs/network-matrix.md` §Audit output):

- **Size/structure:** `sizeTarget`, `sizeCap`, `zipSizeCap`, `zipReadable`, `zipFileCount` (≤512), `zipNoSourceMaps`,
  `zipIndexHtml`, `zip:tiktokConfig`, `zip:html:*` (size/doctype/htmlTag/bodyTag/utf8/adOrientation/noSourceMaps/
  scriptSrc/linkHref/noExternalAssetUrls/forbiddenApis/networkSdk/cta); `doctype`, `htmlTag`, `bodyTag`, `utf8`
  (`<meta charset="utf-8">`, `<!doctype html>`, explicit `<body>…</body>`), `noSourceMaps`, `adOrientation`
  (`portrait,landscape`).
- **No externals / forbidden APIs:** `scriptSrc`, `linkHref`, `noExternalAssetUrls`, `networkSdk`, `forbiddenApis`
  (no `localStorage`/`sessionStorage`/`document.cookie`/`indexedDB`/`eval`/`new Function`); **zero app-level `fetch`**
  in single packages; only allowlisted SDK `<script>` (Google `exitapi.js`, TikTok `playable-sdk.js`; `mraid.js`
  network-injected, not shipped); XML namespace URLs allowlisted; no `window.open` prod; no `window.__ad`.
- **CTA exactly once:** `ctaCallCount=1`. Google `ExitApi.exit` (`adapter=true call=true`); Meta
  `FbPlayableAd.onCTAClick` (`adapter=true call=true`, `FbPlayableAdOccurrences=2`); TikTok `openAppStore`
  (`adapter=true call=true`); preview no per-network rule. `createOnce`. First gameplay tap ≠ store; no replay.
- **Google-specific:** `googleExplicitSvgClosing`. **TikTok-specific:** `Playable_orientation=0`.
- **MRAID:** not in this 4/4 record; **skipped** without `CTA_URL`. When built (with real CTA) it would audit like any
  single HTML; Unity MRAID **3.0** injected, AppLovin MRAID **2.0** injected; no shipped `mraid.js`.
- `dist/ad/report.json` `networks[]` + `summary{total,passed,failed}`; gitignored; not committed.

## E2E evidence (Playwright, production Meta artifact)

`npm run test:e2e` = `playwright test`, **after `npm run build:all`**. Config `playwright.config.ts`; spec
`tests/e2e/playable.spec.ts`. **`1 passed (1 test, ~2.1 min)`**, test name
`production Meta playable: no network, full flow, CTA once`. On production `dist/ad/meta/index.html`
(`1,772,554 B`, `file://`, `waitUntil: "load"`, no dev server); **headless Chromium**; **SwiftShader**
(`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`); local `chromium-1248` /
`chromium_headless_shell-1248` auto-detected (`PLAYWRIGHT_CHROMIUM_EXECUTABLE` override); **1 worker**,
`fullyParallel: false`; timeout **180 s** / expect **20 s**; viewport 390×844; `list` reporter; output `test-results/`
(gitignored). Benign `THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.` *warning* can appear;
not an error.

Assertions in the single test (all passed):

- **Loader hidden:** `#loading` becomes `hidden` after first rendered frame; `#error` hidden; **canvas visible** (WebGL2).
- **No console/page errors:** no `pageerror`; no `console` type `error`; `#error` hidden.
- **Zero network:** **no `http(s)` requests after load** (only `data:`/`blob:`/`file:`; embedded GLB + atlas; no SDK for
  Meta; no analytics/beacons); list empty.
- **No localStorage writes:** `Storage.prototype.setItem` counter `__storageWrites === 0`; no localStorage/sessionStorage/
  cookies/IndexedDB; no `window.__ad`.
- **Full flow, real pointer input:** `idle → tap → wash → turn → tune ×3 → end card CTA`. First tap starts game; **first
  gameplay tap does not open store**; wash front → `#tracker aria-valuenow="50"`; `#turn` (force click; infinite
  attention animation); wash back → `aria-valuenow="100"`; `.ad-tune` visible; **3 tuning choices** clicked (kit →
  wheels → wing); launch; `.store-cta` end card (**mute + CTA only; no replay**); `game.drive` "За руль!".
- **CTA stub exactly once:** injected `FbPlayableAd.onCTAClick`, counter `__ctaCalls`; after `.store-cta` click
  **`__ctaCalls === 1`**.

Not exercised by E2E here (manual/Stage-7 items below): real network SDKs, real `mraid`, real MRAID lifecycle,
real `CTA_URL`, real devices/WebViews, real FPS/first-frame-ms, real network previews, audio-before-gesture E2E
(covered by unit/lifecycle + runtime rules; manual checklist `docs/qa-checklist.md`).

## Size budgets vs `plan.md` §5 (this gate)

| Metric | Target | Result |
| --- | --- | --- |
| Meta single HTML | ≤1.8 MB | **1,772,554 B met** |
| Google/TikTok ZIP | ≤5 MB; ≤512 files | **935,800 B / 1; 935,921 B / 2 met** |
| Unity/AppLovin single | ≤5 MB | not built (no `CTA_URL`); when built ~1.83 MB |
| JS minified | ≤600 KB | **not met (~775 KB); binding Meta ≤1.8 MB met; recorded, not hidden** |
| GLB raw | ≤800 KB | **701,908 B met** |
| External requests | 0 except allowlisted SDK | **met** |
| localStorage/cookies/IndexedDB | 0 | **met** (E2E 0 writes) |
| CTA | exactly once, after interaction | **met** (`ctaCallCount=1`, `createOnce`, E2E `__ctaCalls===1`) |
| Audio | after gesture; mute; suspend background | **met** (unlock on first gesture; `setMuted`; suspend/resume; manual confirm) |

## Known manual items blocked on user (T7.4)

**T7.4 manual sign-off is NOT marked complete.** The following cannot be done by the agent without a real **`CTA_URL`**,
**network accounts**, and **physical devices**. Full actionable checklist + evidence columns:
[`docs/qa-checklist.md`](qa-checklist.md) (T7.2). Carried forward from Stages 5/6 (`docs/stage-6-verification.md`
known gaps; `docs/network-matrix.md` "Real-network QA (not claimed here)"):

1. **Real `CTA_URL`.** CTA destination value is **TBD**; build-time `VITE_CTA_URL` / `--cta=<url>`; never committed,
   never invented; `.env` ignored; `#` placeholder allowed only for non-MRAID. Non-MRAID networks fire CTA once via
   network SDK with **campaign URL from the ad platform** (Google `ExitApi.exit()`, Meta `FbPlayableAd.onCTAClick()`,
   TikTok `window.openAppStore()`); verify real destination on device. **MRAID rejects empty and `#`.**
2. **MRAID builds (Unity / AppLovin).** Currently **not produced** (`[unity] SKIPPED (MRAID)`, `[applovin] SKIPPED
   (MRAID)`). Build with `npm run build:ad --network=unity|applovin --cta=<real-url>` (or `VITE_CTA_URL=<real-url>`;
   `npm run build:all` then includes them); **MRAID `mraid.js` is network-injected, not shipped**; Unity **3.0**,
   AppLovin **2.0**; `mraid.open(CTA_URL)` once; lifecycle `ready`/`viewableChange`/`stateChange`; `isViewable`;
   blocked/missing `mraid` no-op warning, no crash; **≤5 MB**; `npm run audit:ad` after build; `docs/network-matrix.md`.
3. **Network preview tools (real accounts).** Run before launch and record evidence: **Google Ad Preview**,
   **Meta Playable Preview**, **TikTok Ads Manager**, **Unity Ad Testing**, **AppLovin Playable Preview**. Verify
   correct artifact per network, real `CTA_URL`/campaign target, **one CTA**, orientation portrait+landscape,
   **no external requests** beyond allowlisted SDKs, size caps, **blocked-SDK** behavior, real `mraid` presence +
   lifecycle, CSP on the network, RU rendering, no console errors. **Not run here.**
4. **Physical-device QA.** No real hardware/WebView QA. Required devices (`plan.md` §7; `task.md` T7.4): **iPhone
   SE / 11 / 14**, **Pixel 4a / 6a**, **Samsung mid**, **low-end Android**; in-app **WebViews: Facebook / Instagram /
   TikTok / Google**. Required scenarios: cold load, first tap, wash front/back, turn, each tuning choice, launch,
   CTA, mute, background/foreground, rotate, rapid strokes, **WebGL context loss**, **blocked SDK**, no autoplay,
   no externals, no localStorage, no console errors, **first-frame ≤1.5 s**, **interactive ≤2.5 s**, **FPS 60
   stable / 30 min low-end** on device, reduced-motion, WebGL2-missing fallback, etc. `docs/qa-checklist.md`.
5. **Device performance numbers.** First-frame ≤1.5 s mid-mobile and interactive ≤2.5 s are **targets**; **no ms /
   FPS number is claimed** from this automated run (E2E = headless SwiftShader, ~2.1 min, not real hardware). FPS /
   first-frame on real devices is Stage-7 manual evidence. **T4.4 async `readRenderTargetPixelsAsync` deferred**;
   sync `readRenderTargetPixels` 330 ms cadence retained (`docs/stage-4-verification.md`); re-evaluate in Stage 7
   manual pass.
6. **WebGL2-missing fallback** on real old devices and **WebGL context loss** on real hardware: no uncaught crash;
   `webglcontextlost` default prevented; boot-failure `#error` fallback shown; confirm actual behavior on device
   (this build does not claim guaranteed visual recovery after `webglcontextrestored`).
7. **Real network lifecycle.** background/foreground + MRAID `viewableChange`/`stateChange` (`hidden`/`expanded`
   pause; `default`+viewable resume; `document.hidden` hold) on real WebViews; audio suspend/resume on real hardware.
8. **Blocked SDK on real networks.** Google `exitapi.js` blocked / `ExitApi` absent; Meta `FbPlayableAd` absent;
   TikTok `playable-sdk.js` blocked / `openAppStore` absent; `mraid` absent; confirm warning + no crash + CTA at most
   once on real network. (Locally covered: adapter warns, no crash, `createOnce`.)

### What only the user can do

- Provide a **real `CTA_URL`** (build-time `VITE_CTA_URL` / `--cta=<url>`; not committed) and confirm the CTA
  destination; supply **network accounts** for **Google Ad Preview, Meta Playable Preview, TikTok Ads Manager, Unity
  Ad Testing, AppLovin Playable Preview**.
- Let **MRAID Unity/AppLovin** builds be produced with the real CTA (agent cannot invent a URL; `mraid.js` is
  network-injected) and run them in Unity Ad Testing / AppLovin Playable Preview.
- Run **network preview tools** and **physical-device QA** on the listed devices + in-app WebViews; record **evidence**
  in `docs/qa-checklist.md`; then mark **T7.4 `[x]`**. The agent cannot mark T7.4 complete.

## No source / asset / package changes

This T7.1 record adds **only** `docs/stage-7-final-qa.md`, marks **T7.1 `[x]`** in `task.md`. No `src/`, `public/`,
`art/`, `text/`, `scripts/`, `tests/`, `package.json`, `package-lock.json`, `vite.config.js`, `playwright.config.ts`,
`.github/`, `README.md`, `docs/network-matrix.md`, `design.md`, or other source/asset/package edits; no assets touched;
`dist/` + `test-results/` gitignored; **not pushed; no worktrees**. Committed as **`docs: record final automated qa`**.

## Provenance (read vs measured)

- **Read in this checkout:** `plan.md`, `task.md`, `README.md`, `docs/network-matrix.md`, `docs/stage-5-verification.md`,
  `docs/stage-6-verification.md`, `package.json`, `playwright.config.ts`, `tests/e2e/playable.spec.ts`,
  `scripts/build-ad.mjs`, `scripts/audit-playable.mjs`, `src/ad/*`, `src/core/*`, `src/audio/audio.ts`, `src/ui/hud.ts`,
  `src/stages/tune/tune-panel.ts`, `src/stages/finale/finale.ts`, `src/main.ts`, `index.html`, `text/ru.json`,
  `.gitignore`, `.prettierignore`, `tasks/`, `git log`, `git status`, `git config`.
- **Measured/re-run here, output observed:** `npm run build:all`, `npm run audit:ad`, `npm run format:check`,
  `npm run check:all` (typecheck + **12/60** + lint + `build:all` + audit **4/4**), `npm run test:e2e` (**1 passed
  2.1m**); byte sizes via file measurement; `dist/ad/report.json` `summary`; `dist/ad/tiktok/config.json`; stale-artifact
  check after clean; `node -e` read of `text/ru.json`.
