# Car Wash → Tune → Launch — three.js playable ad

A single **vertical three.js WebGL playable ad**: one self-contained build (or small ZIP) that runs inside ad networks. The
player **washes a car** (drag across dirt on the front, turn the car, wash the back), **tunes it** (kit, wheels, spoiler),
watches the **launch** finale, and finishes on an **end card** whose only actions are **mute** and **CTA**. No replay, no
analytics, no external requests, no localStorage/cookies, no autoplay sound. Gameplay text is **Russian (RU only)**.

- Product/art direction (unchanged): [`design.md`](design.md), [`art/direction.md`](art/direction.md)
- Full production plan and budgets: [`plan.md`](plan.md); stage tasks: [`task.md`](task.md)
- Build/audit history and known gaps: [`docs/stage-5-verification.md`](docs/stage-5-verification.md),
  [`docs/stage-4-verification.md`](docs/stage-4-verification.md), [`docs/stage-3.5-verification.md`](docs/stage-3.5-verification.md)
- Network packaging details: [`docs/network-matrix.md`](docs/network-matrix.md)
- Wash system: [`docs/wash-system.md`](docs/wash-system.md); atlas bake: [`docs/stage-3.5-atlas.md`](docs/stage-3.5-atlas.md)

## What it is

- One Vite entry (`index.html` → `src/main.ts`), one WebGL2 `three.js` scene, one shared `requestAnimationFrame`-style
  loop (`renderer.setAnimationLoop`, no second rAF; native `THREE.Timer`, `AnimationMixer` camera).
- Guarded FSM (`src/core/fsm.ts`, contract in `src/types.ts`):
  `idle → intro → front → turn → turning → back → done → tune → launch → cta`. Washing only in `front`/`back`; CTA fires
  exactly once; `cta` is terminal. Stage contract (`Stage`): `enter/update/dt/exit/reset/dispose`.
- Ad abstraction (`src/ad/bridge.ts`, `src/types.ts` `AdPort`): `ready`, `isViewable`, `openStore`, `onPause`/`onResume`,
  `dispose`. Adapter is selected at **compile time** (`__AD_NETWORK__`); unselected adapters are tree-shaken.
- **CTA once** through the network SDK; **no `window.open`** in production networks (preview-only fallback); no
  `window.__ad`/dev hooks in release builds; no `localStorage`/`sessionStorage`/cookies/`indexedDB`; no `eval`/`new Function`.
- **Mute** in HUD; **no autoplay** — audio starts only after first user gesture; `AudioContext` suspend/resume;
  background/MRAID holds pause; `reduced-motion` respected; portrait + landscape in one build; WebGL2 required with a
  fallback CTA screen; loader hidden after first rendered frame; shader precompile (`renderer.compileAsync`) before first
  frame; adaptive DPR (`1.65 → 1.35 → 1.15 → 1.0`, cap 1.65).

## Stack

| Piece | Version / tool |
| --- | --- |
| Language | **TypeScript strict** (`tsc --noEmit`) |
| Rendering | **three.js 0.187.0** (`three` + `three/addons`), **WebGLRenderer / WebGL2**; no WebGPU, no Phaser |
| Bundler | **Vite 8** (`vite.config.js`; `base: ./`; `__AD_PACKAGE__`/`__AD_NETWORK__` defines; no source maps) |
| Unit tests | **Vitest 5** (`tests/unit`) |
| E2E | **Playwright** `@playwright/test` (`tests/e2e`, headless Chromium, SwiftShader, 1 worker, `playwright.config.ts`) |
| Lint / format | **ESLint 10** + **Prettier 3** (`format:check`) |
| Ad packaging | `scripts/build-ad.mjs` (single HTML / ZIP via `fflate`, deterministic); `scripts/audit-playable.mjs` compliance audit |
| Assets | `scripts/prepare-coupe.py`, `scripts/optimize-model.mjs`, `scripts/bake-atlas.py` |
| Node | Node 22 in CI; `npm ci` installs locked deps (`package-lock.json`) |

## Quick start

```bash
npm ci
npm run dev          # Vite dev server on http://127.0.0.1:4173 (preview ad adapter)
```

## Commands

All scripts are in `package.json`. Ad builds are CTA-safe by default (`CTA_URL` policy below).

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server; `__AD_NETWORK__="preview"`, `__AD_PACKAGE__="dev"`; preview CTA opens `VITE_CTA_URL` if set. |
| `npm run build` | Plain Vite production build → `dist/` (`__AD_PACKAGE__="zip"`, `__AD_NETWORK__="preview"`; keeps `dist/ad`). |
| `npm run build:ad -- --network=<n>` | One ad network build → `dist/ad/<network>/index.html` (+ ZIP); `<n>` = `google\|meta\|tiktok\|unity\|applovin\|preview`; `--cta=<url>`, `--package=single\|zip`. |
| `npm run build:all` | `build-ad.mjs --network=all`: Meta + Google + TikTok + preview + MRAID when CTA allows; **MRAID Unity/AppLovin skipped with a clear message when no CTA**; writes `dist/ad/report.json`. |
| `npm run audit:ad` | `node scripts/audit-playable.mjs`: size, ZIP file count/contents, external allowlist, forbidden APIs, CTA-once, tags, orientation, SDK order → **non-zero exit on any FAIL**; `dist/ad/report.json`. Also `--fixture=<html> [--network=<n>]`. |
| `npm run assets:atlas` | `python scripts/bake-atlas.py`: rebake `public/models/coupe-atlas.{png,webp,json}` from `public/models/coupe-game.glb` (Python 3.11 + numpy + Pillow; deterministic). |
| `npm run assets:optimize` | `node scripts/optimize-model.mjs`: reproducible GLB optimization → `public/models/coupe-game.glb`; `--check`, `--input`, `--output`; source `art/source/coupe.glb` untouched; ≤800 KB. |
| `npm run typecheck` | `tsc --noEmit` (strict). |
| `npm run test` | `vitest run` (unit; no browser/WebGL needed). |
| `npm run test:watch` | Vitest watch mode. |
| `npm run test:e2e` | `playwright test`. **Run `npm run build:all` first** — E2E targets `dist/ad/meta/index.html`; one worker; local Chromium; SwiftShader. |
| `npm run lint` | `eslint .`. |
| `npm run format` / `npm run format:check` | Prettier write / check (`src`, `tests`, `scripts`). |
| `npm run check` | `typecheck + test + lint`. |
| `npm run check:all` | `typecheck + test + lint + build:all + audit:ad`. CI `.github/workflows/ci.yml` also runs `format:check`, `npx playwright install --with-deps chromium`, `test:e2e`. |
| `npm run check:single-no-fetch` | Verify no app-level `fetch` in single-file packages. |

```bash
npm run check:all                                  # full local gate
npm run build:ad -- --network=meta                 # dist/ad/meta/index.html
npm run build:ad -- --network=google               # dist/ad/google.zip
npm run build:ad -- --network=tiktok               # dist/ad/tiktok.zip + config.json
npm run build:ad -- --network=unity  --cta=<url>   # MRAID; FAILS without a real URL
npm run build:ad -- --network=applovin --cta=<url> # MRAID; FAILS without a real URL
npm run build:all && npm run audit:ad && npm run test:e2e
```

## Network matrix

Per-network packaging, CTA, MRAID, orientation, current artifact, size, and **external allowlist**:
[`docs/network-matrix.md`](docs/network-matrix.md). Summary (details in [`plan.md`](plan.md) §4):

| Network | Package | Cap | CTA | MRAID | Orientation |
| --- | --- | --- | --- | --- | --- |
| **Google Ads** | ZIP, `index.html` at root | 5 MB, ≤512 files | `ExitApi.exit()` (`exitapi.js` in head) | no | responsive portrait + landscape; `<meta name="ad.orientation" content="portrait,landscape">`; explicit SVG closing tags |
| **Meta** | single self-contained HTML | target **≤1.8 MB**, hard 2 MB; **build hard-stop at 1.8 MB** | `FbPlayableAd.onCTAClick()` | forbidden | responsive portrait + landscape |
| **TikTok** | ZIP + `config.json` at root (`{"Playable_orientation":0}`) | <5 MB compressed | `window.openAppStore()` via TikTok SDK (before app module) | no | `Playable_orientation=0` + `ad.orientation` |
| **Unity Ads** | single HTML | <5 MB | `mraid.open(CTA_URL)` | **3.0 injected by network; no `mraid.js` shipped** | responsive portrait + landscape; `ad.orientation` |
| **AppLovin** | single HTML | ≤5 MB | `mraid.open(CTA_URL)` | **2.0 injected by network; no `mraid.js` shipped** | responsive portrait + landscape; `ad.orientation` |

Universal rules: **no external requests except allowlisted network SDKs**; no localStorage/cookies/IndexedDB; no autoplay;
first gameplay tap never opens store; **one CTA call**; UTF-8; `<!doctype html>` + explicit `<html>/<body>`; `ad.orientation`;
no source maps; no `window.__ad`; no analytics/beacons; RU-only; end card = mute + CTA only; **no replay**.

### Current artifacts

Measured outputs of `npm run build:all` (`dist/`, gitignored; byte sizes, not kB; verified with `npm run audit:ad`):

| Artifact | Size |
| --- | --- |
| Meta single HTML `dist/ad/meta/index.html` | **1,801,885 B** (≤1.8 MB; 1.8 MiB audit cap) |
| Google ZIP `dist/ad/google.zip` (1 file `index.html`) | **946,531 B** |
| TikTok ZIP `dist/ad/tiktok.zip` (`index.html` + `config.json`, `Playable_orientation=0`) | **946,646 B** |
| preview single HTML `dist/ad/preview/index.html` | **1,859,480 B** (QA only, not a network submission) |

**MRAID (Unity / AppLovin) is skipped until `CTA_URL` is provided.** With no CTA, `npm run build:all` prints
`[unity] SKIPPED (MRAID)` / `[applovin] SKIPPED (MRAID)`; no MRAID artifact is produced in this record. Full audit
details, per-check list, and adapter tree-shaking evidence: [`docs/stage-5-verification.md`](docs/stage-5-verification.md).

## CTA_URL policy

- **CTA URL value is TBD.** It is a **build-time input**, never committed, never invented; no real store URL in the repo.
  Conceptually one `CTA_URL` (`mraid.open(CTA_URL)`; `plan.md` calls it `CTA_URL`); implemented as **`VITE_CTA_URL`**
  env + `--cta=<url>` flag to `scripts/build-ad.mjs`; `.env` is ignored. Runtime reads `VITE_CTA_URL`
  (`src/config.ts` `AD.ctaUrl`, default `#`); `#` placeholder allowed for non-MRAID networks.
- **MRAID builds (Unity / AppLovin) fail without a real URL.** `npm run build:ad --network=unity|applovin` exits **1**
  unless a real `CTA_URL` is supplied (`--cta=<url>` / `VITE_CTA_URL=<url>`); empty and `#` are rejected
  (`mraid.open(CTA_URL)` needs a real target). **`npm run build:all` skips MRAID with a clear message when no CTA is
  supplied.** MRAID `mraid.js` itself is network-injected, not shipped. MRAID remains skipped until `CTA_URL`.
- **Other networks use campaign URL.** Non-MRAID networks fire CTA **once** through the network SDK and take the CTA
  **campaign URL from the ad platform's campaign configuration**; no hardcoded store URL; `CTA_URL` is not required and
  `#` placeholder is allowed. **Google** `ExitApi.exit()`, **Meta** `FbPlayableAd.onCTAClick()`, **TikTok**
  `window.openAppStore()`. The **preview** adapter (dev/QA only) opens `CTA_URL` via `window.open` when set, no-op `#`
  otherwise. CTA is never bound to the first gameplay tap; `src/ad/cta.ts` `createOnce` guarantees exactly one call;
  finale throws if CTA wiring is missing.
- **No `window.open`** in production network builds; no replay; no store URL in source.

## Architecture

Repo root: `src/`, `scripts/`, `tests/`, `public/`, `art/`, `text/`, `docs/`, `plan.md`, `task.md`, `design.md`,
`index.html`, `vite.config.js`, `playwright.config.ts`, `.github/workflows/ci.yml`, `legacy/` (archived, not in build).

```text
src/
  main.ts                 bootstrap, error boundary, loader reveal, WebGL fallback
  app.ts                  2-line barrel: `createApp` + `App`
  app/
    create-app.ts         platform composition: renderer, scene/environment, lights, hero, ad, HUD, FSM
    game-app.ts           stages, input, event wiring, frame, loop, lifecycle, dispose
    flow.ts               FSM + intro/turn/shine timers; forwards `flow:change`
    events.ts             typed global event bus (`GameEventMap`, `createEventBus`, `gameBus`)
    input.ts              StrokeInput + idle Space/Enter + one-shot audio unlock
    viewport.ts           renderer resize + adaptive pixel ratio + wash invalidation
    wiring.ts             discrete events -> flow/HUD/audio/camera/finale
    debug.ts              dev-only `__ad` inspector
  camera/
    director.ts           CameraDirector: poses, mixer clips, idle orbit, reduced motion, stop()
    poses.ts              authored camera poses + timings
  input/
    stroke-input.ts       screen-space pointers (7 px / 64 cap), coalesced, final point
  config.ts               timings, camera poses, quality steps, budgets (BUDGETS), AD inputs
  content.ts              RU strings from text/ru.json (`t`, `content`); structured for later languages
  types.ts                Stage + AdPort + AdNetworkId contracts
  vite-env.d.ts           `__AD_PACKAGE__`, `__AD_NETWORK__`, `VITE_*`
  core/
    renderer.ts           WebGLRenderer, DPR, resize, context loss, pixel ratio
    loop.ts               single `renderer.setAnimationLoop`, THREE.Timer, pause/resume, dt clamp
    fsm.ts                guarded FSM (`createFlow`); `src/core/progress.ts` wash progress
    assets.ts             GLB load (embedded `#ad-car-data` or relative fallback), cache
    quality.ts            adaptive DPR controller
  ad/
    bridge.ts             compile-time adapter selection (`__AD_NETWORK__`); AdPort factory
    cta.ts                `createOnce` — CTA exactly once
    lifecycle.ts          visibility + MRAID viewable/stateChange/ready -> pause/resume
    globals.d.ts          `ExitApi`, `FbPlayableAd`, `mraid`, `openAppStore` window typing
    networks/google.ts    `ExitApi.exit()`
    networks/meta.ts      `FbPlayableAd.onCTAClick()`
    networks/tiktok.ts    `window.openAppStore()`
    networks/mraid.ts     MRAID 2/3; `mraid.open(CTA_URL)` once; viewability; no SDK script
    networks/simple.ts    shared adapter plumbing
    networks/preview.ts   dev/preview only (`window.open` fallback)
  entities/
    car.ts                GLB nodes, wheels, damage, restore, part install
    garage.ts             garage geometry, merge, dispose
    primitives.ts         box/mesh/material/group helpers
  stages/                 (Stage contract in src/types.ts)
    wash/
      wash-stage.ts       wash owner: dirt/view/fx/meter, side/baseline/score, 330 ms readback
      build-washer-model.ts  washer geometry/materials/merge/dispose
      washer-view.ts      washer scene, place/drip/hide/render, dispose
      wash-overlay-view.ts  SVG jet/spray/flow + win glints
      wash-particles.ts   84-drop instanced spray pool + CSS projection
      wash-fx.ts          thin washer + overlay + particles composition
      surface-dirt.ts     ShaderMaterial + onBeforeCompile dirt brush; packed16 readback
      view-wash.ts        WebGLRenderTarget + DepthTexture; measure/sweep
      atlas.ts            baked coverage loader; runtime uv1 unwrap
      shaders/*.glsl      17 imported shader sources (`?raw`; defines, no TS interpolation)
    tune/
      tune-stage.ts       stage state, 690 ms drop, pick guards, `tune:*`
      tune-panel-view.ts  DOM/CSS/keyboard view
      parts.ts            choices, timings, spring constants
    finale/
      finale-stage.ts     launch timeline, camera, garage, lighting, audio, CTA
      night-road.ts       night road/stars/lamps; reset/dispose
      smoke.ts            92-puff instanced smoke
      end-card-view.ts    end card + once CTA (`finale:cta`)
      lighting.ts         day->night background/fog/lights + restore
  ui/
    hud.ts                screens, hints, progress, mute, CTA; wash-meter.ts; part-art
    styles.css            tokens, portrait/landscape layout; wash-meter.css; loader `#loading`
  audio/                  (unchanged; Foley deferred)
    audio.ts              AudioContext, unlock on first gesture, buses, suspend/resume, mute
    synth.ts              code-generated SFX (no audio files)
    presets.json          trimmed presets
scripts/                  (repo root)
  build-ad.mjs            single/zip per network; embed GLB+atlas; allowlisted SDK injection; CTA validation; Meta hard-stop
  audit-playable.mjs      size/files/externals/forbidden APIs/CTA-once/tags/orientation/SDK; `auditHtml`; `--fixture`
  prepare-coupe.py        source model pipeline (Python; trimesh/shapely/xatlas + .pydeps)
  optimize-model.mjs      reproducible GLB optimization (gltf-transform + sharp); `--check`
  bake-atlas.py           offline wash coverage bake (numpy + Pillow); PNG + lossless WebP + JSON
  check-single-no-fetch.mjs no app-level fetch in single packages
tests/
  unit/                   FSM + guards, progress, CTA-once, adapters, MRAID, lifecycle, content/RU,
                          atlas (PNG/WebP/embedded/no-network), model validation, quality/DPR
  e2e/                    Playwright on built Meta HTML: loader, canvas, no console errors, zero external http(s),
                          no localStorage writes, full pointer flow, CTA-once; `playwright.config.ts`
```

## Asset pipeline

Art direction lives in [`design.md`](design.md) + [`art/direction.md`](art/direction.md); **don't redesign art**.

```text
art/source/coupe.glb                          source coupe (never modified; ~7.3 MB source)
   │  scripts/prepare-coupe.py                split disconnected pieces, rename nodes, wheels extras,
   │                                          rebake embedded maps, generate UV1; Python + trimesh/shapely/xatlas
   │                                          + Pillow; `.pydeps`; run manually with Python
   ▼
public/models/coupe-game.glb                  runtime GLB, self-contained (embedded textures; KHR_mesh_quantization;
   │                                          9 named nodes body/tire_*/rim_*; TEXCOORD_1 uv1 on body; one material;
   │                                          tire extras center/radius/outerX; no meshopt; ≤800 KB raw)
   │  npm run assets:optimize                 scripts/optimize-model.mjs (reproducible; idempotent; --check)
   ▼
public/models/coupe-game.glb (optimized)     shipped runtime GLB; inlined base64 `#ad-car-data` in ad builds

public/models/coupe-game.glb
   │  npm run assets:atlas                    scripts/bake-atlas.py (offline; same hood/fender damage as src/entities/car.ts;
   │                                          Python 3.11 + numpy + Pillow; deterministic; coverage-only, no baked unwrap)
   ▼
public/models/coupe-atlas.png                512² RGBA coverage (packed16 area in RG)
public/models/coupe-atlas.webp               lossless, pixel-identical; used for Meta single build
public/models/coupe-atlas.json               size/pad/triangles/occupied/maxDensity/uv1 params/sourceSha256
                                             inlined base64 `#ad-atlas-data` in ad builds; PNG for ZIP/dev, WebP for Meta
```

Notes: coverage-only bake; runtime `uv1` unwrap kept (baking unwrap would exceed the Meta budget; see
[`docs/stage-3.5-atlas.md`](docs/stage-3.5-atlas.md)); `prepare-coupe.py` needs trimesh/shapely/xatlas and `.pydeps`
(absent in this checkout; runtime GLB + atlas are committed); `npm run assets:optimize` needs Node only;
`npm run assets:atlas` needs Python 3.11 + numpy + Pillow. Asset sizes/history:
[`docs/stage-4-assets.md`](docs/stage-4-assets.md), [`docs/stage-4-verification.md`](docs/stage-4-verification.md).

## Budgets / limits

Targets (`plan.md` §5; `src/config.ts` `BUDGETS`; enforced by `scripts/audit-playable.mjs` + build hard-stops):

| Metric | Target |
| --- | --- |
| **Meta single HTML** | **≤1.8 MB** (1,887,436.8 B; hard 2 MB); **build exits 1 above 1.8 MB**; not relaxed |
| Google / TikTok ZIP | ≤5 MB compressed; **≤512 files**; `index.html` at root |
| Unity / AppLovin single HTML | ≤5 MB |
| JS minified | ≤600 KB target (known gap; whole-file Meta ≤1.8 MB is what's enforced — see `docs/stage-5-verification.md` known gaps) |
| GLB raw | ≤800 KB (`npm run assets:optimize`, `--check`) |
| First frame | ≤1.5 s mid mobile (mechanism in place; device timing = Stage 7) |
| Interactive | ≤2.5 s |
| FPS | 60 stable; 30 minimum on low-end; adaptive DPR 1.65→1.0 |
| Draw calls | ≤60 (documented measured: idle/front ~37, turn ~26 after merge; see `docs/stage-4-verification.md`) |
| Triangles | ≤50k (documented idle/front exception ~67k incl. ~18k washer viewmodel; not hidden; `docs/stage-4-verification.md`) |
| External requests | **0** except allowlisted network SDKs |
| localStorage / cookies / IndexedDB | **0** |
| CTA | **exactly once, after interaction**; no replay; end card mute + CTA only |
| Audio | only after user gesture; mute works; suspend on background |
| UTF-8; `<!doctype html>`; `<html>/<body>`; `ad.orientation`; no source maps; no `eval`/`new Function`; no `window.__ad` | required |
| Google explicit SVG closing; TikTok `Playable_orientation=0`; SDK allowlist | required |

**External allowlist** (only `<script src>` externals): Google `https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js`;
TikTok `https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js`; MRAID `mraid.js` injected
by network (not shipped). XML namespace URLs (`www.w3.org/...`) are not network requests. Full list:
[`docs/network-matrix.md`](docs/network-matrix.md).

## QA checklist

1. **Local gate:** `npm run check:all` (typecheck + test + lint + build:all + audit:ad) and `npm run format:check`; CI
   `.github/workflows/ci.yml` (Node 22, `npm ci`, build, audit, `npx playwright install --with-deps chromium`, E2E).
2. **Build + audit:** `npm run build:all` → `npm run audit:ad`; confirm sizes in `dist/ad/report.json`; confirm Meta
   ≤1.8 MB hard-stop; confirm MRAID skipped message or built with real `CTA_URL`; `node scripts/audit-playable.mjs
   --fixture=<broken.html>` **fails**; `npm run check:single-no-fetch`.
3. **E2E:** `npm run build:all` then `npm run test:e2e` (see Troubleshooting → Playwright); no flake in two consecutive runs.
4. **Runtime (headless + device):** cold start; first tap; no audio before gesture; **no external requests**; no
   localStorage; mute; orientation rotate; portrait + landscape; rapid strokes; wash front/back; turn; each tuning
   choice; launch; **CTA once**; first tap not store; background/foreground; MRAID viewable/state; blocked SDK;
   **WebGL2 context loss**; WebGL2-missing fallback; no `window.__ad`; no replay; zero console errors; no source maps.
   Scenario list: `plan.md` §7.
5. **Network previews before launch:** Google Ad Preview; Meta Playable Preview; TikTok Ads Manager; Unity Ad Testing;
   AppLovin Playable Preview; verify `CTA_URL`, one CTA, orientation, no externals, size. Real **device QA**
   (iPhone SE/11/14, Pixel 4a/6a, Samsung mid, low-end Android, in-app WebViews Facebook/Instagram/TikTok/Google) is
   Stage 7; **not claimed here**. `CTA_URL`, network previews, device QA remain open.
6. **Assets reproducible:** `npm run assets:optimize -- --check`; `npm run assets:atlas` diff clean; source art untouched.

## Troubleshooting

**Playwright / local browser**
- Run `npm run build:all` **before** `npm run test:e2e`; E2E loads `dist/ad/meta/index.html` (`file://`/local; no dev server needed).
- Install browser: `npx playwright install --with-deps chromium`. Playwright prefers a **locally installed Chromium**
  (this environment has `chromium-1248` / `chromium_headless_shell-1248` under `%LOCALAPPDATA%/ms-playwright`; auto-detected,
  newest headless shell wins). Override with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=<path-to-chrome.exe>`.
- Headless WebGL uses SwiftShader: `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`;
  benign `THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.` warning can appear; not an error.
- One worker, `fullyParallel: false`, timeout 180 s / expect 20 s; slow SwiftShader → rerun; `test-results/` output is
  gitignored. CI runs `npx playwright install --with-deps chromium` first. Node 22.
- Only built artifacts are tested; `npm run build` alone is not enough for `test:e2e`.

**CTA URL**
- `CTA_URL` value is **TBD**; nothing hardcodes a store URL. Non-MRAID networks use campaign URL via network SDK; `#`
  placeholder allowed for Google/Meta/TikTok/preview; **MRAID rejects empty and `#`**.
- `npm run build:ad --network=unity|applovin` **fails** with `MRAID network ... requires a real CTA URL` unless
  `--cta=<url>` / `VITE_CTA_URL=<url>`. Provide it in build env (CI secret); `.env` ignored.
- `npm run build:all` **skips MRAID** printing `[unity] SKIPPED (MRAID): no CTA...`; nothing is invented; build continues.
- Runtime no-op warnings `[ad] MRAID CTA_URL is not configured` / `[ad] preview CTA has no CTA_URL` mean no real URL was
  compiled in; rebuild with `--cta`. CTA still fires exactly once; blocked SDK logs a warning, never throws.

**MRAID skipped until `CTA_URL`**
- `npm run build:all` includes Unity/AppLovin in `ALL_NETWORKS` but **skips them when no CTA**; build MRAID explicitly:
  `npm run build:ad --network=unity --cta=<url>`. MRAID runtime needs network-injected `mraid`; no `mraid.js` shipped;
  missing `mraid` → CTA no-op warning, no crash. Unity = MRAID 3.0, AppLovin = MRAID 2.0; `ad.orientation` portrait+landscape.
- `npm run audit:ad` audits what exists in `dist/ad/`; **clean `dist/ad`** if a previous run left artifacts
  (leftover artifacts are audited too); don't hand-edit `dist`.

**General**
- `npm run audit:ad` non-zero = read `dist/ad/report.json` `failures[]`; common causes: external URL, forbidden API,
  missing `ad.orientation`, missing explicit SVG close, `Playable_orientation`, size/file-count, CTA count, `mraid.js`.
- `npm run check:single-no-fetch` failure = app-level `fetch` in single build; `__AD_PACKAGE__="single"` tree-shakes fallbacks.
- `npm run assets:atlas` needs Python 3.11 + numpy + Pillow; `prepare-coupe.py` additionally needs trimesh/shapely/xatlas
  + `.pydeps` (absent here); `npm run assets:optimize` needs Node + committed `sharp`.
- WebGL2 required; no WebGL2 → fallback CTA screen; context loss handled; `KHR_mesh_quantization` native (no decoder);
  no meshopt; `compileAsync` failure warns, never blocks boot.
- `npm run lint` uses ESLint; `npm run format` / `format:check` Prettier; `npm run typecheck` strict.
- Help: `node scripts/build-ad.mjs --help` semantics = `--network|--cta|--package`; `node scripts/audit-playable.mjs --fixture=...`.
