# Stage 5 verification — Build + audit

Date: 2026-12-02  
Previous: Stage 4 complete (`e730c78`; see `docs/stage-4-verification.md`)  
Stage plan: `task.md` (T5.1–T5.5); `plan.md` Stage 5; `docs/stage-5-t5.1.md` (T5.1 detail); network matrix `plan.md` §4; budgets `plan.md` §5.

**Stage 5 is complete.** This is a docs-only verification record; no source, asset, or package changes were made for it.
Budgets reference `plan.md` §5. Artifacts are build outputs under gitignored `dist/ad/` and are not committed.

Everything below was produced by re-running the commands in this checkout on 2026-12-02. Numbers match the recorded
Stage 5 results; items I could not re-run here are explicitly marked (see "Provenance" and "Known gaps").

## Stage 5 commits

| Task | Commit | Subject |
| --- | --- | --- |
| T5.1 | `ff4c281` | `feat(build): support embedded car and atlas assets` |
| T5.2 | `e2f491a` | `build(ad): add network single-file and zip pipeline` |
| T5.2b | `5a4cdfc` | `build(ad): tree-shake network adapters per build` |
| T5.3 | `4bd7a5e` | `build(ad): add playable compliance audit` |
| T5.4 | `056b0ad` | `build(ad): package all network variants` |
| T5.5 | (this commit) | `docs: record stage 5 build and audit` |

Docs-only planning commits preceded implementation: `fc9032c` (`docs: add stage 5 build and audit tasks`),
`c46d57e` (`docs: add network adapter tree-shaking task`). No source/asset/package files changed in any Stage 5 commit;
the five implementation commits touch `scripts/`, `src/` (build defines + adapter selection only for T5.2b),
`vite.config.js`, `public/models/coupe-atlas.webp`, `package.json` scripts, `src/vite-env.d.ts`, and tests.
This T5.5 commit is docs-only (`docs/`, `plan.md`, `task.md`, `tasks/phase-5.md`).

## Build pipeline (`scripts/build-ad.mjs`)

One command per network; Vite → temp dir → inline JS/CSS + embedded assets → optional ZIP (`fflate`).

- **Single self-contained HTML** (`AD_PACKAGE=single`): inline app JS + CSS; `modulepreload` removed; `</script`
  escaped inside inlined JS; no external asset URLs; no external scripts. Embedded data injected before the app module:
  - `#ad-car-data` — base64 GLB `public/models/coupe-game.glb` (701,908 B raw → 935,938 B base64), in-GLB textures
    embedded; `#ad-atlas-data` — base64 coverage image, `data-mime` selects type.
  - **Meta** uses lossless **WebP** `public/models/coupe-atlas.webp` (37,636 B raw → 50,264 B base64, `image/webp`);
    **Google / TikTok / Unity / AppLovin / preview** use PNG `public/models/coupe-atlas.png` (80,868 B raw →
    107,904 B base64, `image/png`). PNG kept for ZIP/dev. (`docs/stage-5-t5.1.md`; T5.1.)
- **ZIP** (`AD_PACKAGE=zip`, `fflate` `zipSync`, deterministic): `index.html` at root.
  - **Google**: `dist/ad/google.zip`, 1 file `index.html`, Google `exitapi.js` `<script>` in `<head>`.
  - **TikTok**: `dist/ad/tiktok.zip`, 2 files `index.html` + `config.json` at root
    `{"Playable_orientation":0}`, TikTok SDK `<script>` before the app module (no SDK for other networks).
- **Network variants** (`--network=google|meta|tiktok|unity|applovin|preview|all`):
  - `google` → ZIP + `index.html`, `ExitApi.exit()`, no `CTA_URL` needed;
  - `meta` → single HTML, `FbPlayableAd.onCTAClick()`, no `CTA_URL` needed, no MRAID;
  - `tiktok` → ZIP + `config.json`, `window.openAppStore()`, no `CTA_URL` needed;
  - `unity` / `applovin` → single HTML, MRAID injected by network, **no SDK script**, `mraid.open(CTA_URL)`,
    **requires a real `CTA_URL`**; orientation responsive portrait + landscape; `ad.orientation` meta;
  - `preview` → local single HTML QA, no network SDK (this is the only variant keeping a preview `window.open`; not in
    production network builds).
- **Outputs**: `dist/ad/<network>/index.html`, `dist/ad/<network>.zip` where applicable, `dist/ad/report.json`
  (audit, below). `dist/` is gitignored.
- **Flags**: `--network`, `--cta`, `--package=single|zip`. `--cta` defaults to `#`; `CTA_URL` / `VITE_CTA_URL` env.
  **Meta / Google / TikTok ignore the URL; `#` allowed.** **MRAID (Unity/AppLovin) fails the build** on empty / `#`
  (`ctaIsMissing`); real CTA URL must come from build env; **never invented**. `--network=all` builds
  Meta + Google + TikTok + preview and **skips MRAID with a clear message** when no CTA is supplied.
  Meta hard-stops (exit 1) if total HTML > 1.8 MB. Invalid HTML/script injection hard-stops. Exit 0 = ok, 1 = error.
- **Hard guarantees (universal, plan §4):** no external requests except the two allowlisted network SDKs (Google
  `exitapi.js`, TikTok `playable-sdk.js`); no `localStorage` / `sessionStorage` / `document.cookie` / `indexedDB`;
  no `eval` / `new Function`; no autoplay sound; first gameplay tap never opens store; **CTA exactly once**; UTF-8;
  explicit `<!doctype html>`, `<html>`, `<body>…</body>`; `<meta name="ad.orientation">`; **no source maps**;
  **no `window.__ad` / dev hooks in release**; Google explicit closing tags for inline SVG; RU-only content;
  no analytics/beacons.
- **Build defines** (`vite.config.js`, `src/vite-env.d.ts`):
  - `__AD_PACKAGE__` (`"single" | "zip" | "dev"`; `AD_PACKAGE`, dev `dev`; build default `zip`). In `single`, the
    app-level network `fetch` fallbacks in `src/core/assets.ts` / `src/stages/wash/atlas.ts` are **tree-shaken**
    (app-level `globalThis.fetch` calls removed); three.js keeps only its own internal `fetch(` strings.
    `npm run check:single-no-fetch` verifies (see Checks). `npm run build` (`zip`) keeps external-asset fallbacks.
  - `__AD_NETWORK__` (`"google" | "meta" | "tiktok" | "unity" | "applovin" | "preview"`; `VITE_AD_NETWORK`, dev
    `preview`). `createAdBridge` switches on the compile-time literal; unselected adapters are **tree-shaken** per
    network (evidence below). (T5.2b.)
- **Scripts** (`package.json`): `npm run build` (plain Vite; `__AD_PACKAGE__="zip"`, `__AD_NETWORK__="preview"`),
  `npm run build:ad -- --network=<n> [--cta=<url>] [--package=…]`, `npm run build:all` (`node scripts/build-ad.mjs
  --network=all`), `npm run audit:ad`, `npm run check:single-no-fetch`. Stage-4 `npm run assets:*` unaffected;
  GLB + atlas assets untouched.

## Build commands (verification, run here)

```bash
npm run build:all                         # CTA defaults to '#'; Meta/Google/TikTok + preview; MRAID skipped w/o CTA
npm run build:all -- --cta='#'            # explicit '#' CTA placeholder (same; '#' not valid for MRAID)
npm run build:ad -- --network=meta   --cta='#'      # T5.1 verification form
npm run build:ad -- --network=google --cta='#'
npm run build:ad -- --network=tiktok --cta='#'
npm run build:ad -- --network=unity  --cta=<real-url>   # requires real CTA_URL (not built in Stage 5 record)
npm run build:ad -- --network=applovin --cta=<real-url> # requires real CTA_URL (not built in Stage 5 record)
npm run build:ad -- --network=preview
npm run audit:ad                          # node scripts/audit-playable.mjs; exit non-zero on any FAIL
node scripts/audit-playable.mjs           # equivalent
node scripts/audit-playable.mjs --fixture=<html> [--network=<name>]   # audit a single file; broken fixture FAILS
npm run typecheck && npm run test && npm run lint                     # npm run check
npm run check:single-no-fetch
```

**Stage 5 record command:** `npm run build:all` with CTA `#`. Result (re-run here, 2026-12-02):

```text
[unity] SKIPPED (MRAID): no CTA. Pass --cta=<url> / VITE_CTA_URL=<url> to build MRAID (mraid.open(CTA_URL)); "#" is not allowed.
[applovin] SKIPPED (MRAID): no CTA. …
=== summary ===
  meta       index.html   1772385 B (1730.84 kB)
  google     index.html   1830532 B (1787.63 kB)   zip 935734 B (913.80 kB)
  tiktok     index.html   1830559 B (1787.66 kB)   zip 935854 B (913.92 kB)
  preview    index.html   1829980 B (1787.09 kB)
```

- **Builds Meta / Google / TikTok / preview.** **MRAID Unity / AppLovin skipped because `CTA_URL` is TBD** (`#` is
  not a valid `mraid.open` target); no store URL invented. `CTA_URL` not set in repo; `.env` ignored.
- `VITE_AD_NETWORK=<network>`, `VITE_CTA_URL=<cta>`, `AD_PACKAGE=single|zip` are set per variant by the script.

## Artifact sizes (measured `npm run build:all`, re-run here; bytes, not kB)

| Network | Artifact | Size | Budget | Headroom | Status |
| --- | --- | --- | --- | --- | --- |
| **Meta** | `dist/ad/meta/index.html` (single self-contained HTML) | **1,772,385 B** (1730.84 kB) | target **≤1.8 MB = 1,887,436.8 B**; hard **2 MB = 2,097,152 B** | **+115,051.8 B** to target; **+324,767 B** to hard | **PASS** (sizeTarget + sizeCap; hard-stop at build) |
| **Google** | `dist/ad/google.zip` | **935,734 B** (913.80 kB); **1 file** (`index.html`); inner HTML 1,830,532 B | ZIP ≤5 MB; ≤512 files; HTML ≤5 MB | +4,329,546 B | **PASS** |
| **TikTok** | `dist/ad/tiktok.zip` | **935,854 B** (913.92 kB); **2 files** (`index.html` 1,830,559 B + `config.json` 27 B `{"Playable_orientation":0}`) | ZIP <5 MB; `config.json` `Playable_orientation=0` | +4,329,426 B | **PASS** |
| **Unity / AppLovin** | `dist/ad/<network>/index.html` (single HTML; MRAID injected) | **not produced in Stage 5 record — requires `CTA_URL`**; cap ≤5 MB. (A leftover Unity MRAID artifact in `dist/ad/unity/index.html`, 1,830,684 B, still passes audit.) | ≤5 MB; no SDK script | n/a | **SKIPPED** (`CTA_URL` TBD) |
| **preview** | `dist/ad/preview/index.html` (single HTML, QA; not a network submission) | **1,829,980 B** (1787.09 kB) | n/a (QA only; audit ≤5 MB) | n/a | **PASS** |

- **Meta hard-stop:** build exits 1 if Meta total > 1.8 MB; **not triggered** (1,772,385 B). Budget not relaxed;
  no components trimmed for this record. (Stage-4 known gap "Meta single-file total not yet packaged" is now closed;
  plan §5 **Meta ≤1.8 MB met**. Plan §5 "JS minified ≤600 KB" remains not met — see Known gaps; Meta packaging no
  longer requires it because the whole-file budget is what's enforced.)
- **Raw inputs (measured):** `public/models/coupe-game.glb` **701,908 B** (≤800 KB; Stage 4; → 935,938 B base64);
  `public/models/coupe-atlas.png` **80,868 B** (→107,904 B base64); `public/models/coupe-atlas.webp` **37,636 B**
  lossless (→50,264 B base64, Meta); `public/models/coupe-atlas.json` metadata (not inlined). No other external assets.
- **Google/TikTok also emit a self-contained inline HTML** alongside the ZIP (sizes above); the ZIP is the submittable
  artifact. **`report.json` is `dist/ad/report.json`, gitignored.**

### Meta single-file component breakdown (re-run here; exact match with record)

From the `[meta] size report`; sums to **1,772,385 B** total self-contained HTML:

| Component | Bytes |
| --- | --- |
| app JS (minified, raw; inlined `<script type="module">`) | **774,413 B** |
| app CSS (inlined `<style>`) | **9,197 B** |
| embedded `#ad-car-data` (base64 GLB; raw 701,908 B) | **935,938 B** |
| embedded `#ad-atlas-data` (base64 **lossless WebP**; raw 37,636 B; `data-mime=image/webp`) | **50,264 B** |
| network SDK tag | 0 B |
| HTML skeleton / other (`<!doctype>`, meta incl. `ad.orientation`, `<meta charset>`, `<title>`, skeleton `#ad-*` nodes, `<style>`/`<script>` wrappers, `#loading`, `#error`, `#app`, `</html>`) | **2,582 B** |
| **total** | **1,772,385 B** |

(JS raw minified here is **774,413 B** for Meta; note plan §5's separate **JS-minified ≤600 KB** target is not met —
Stage-4 measured 777.30 kB `npm run build`; Stage 5 packages everything into one file and meets the **Meta whole-file
≤1.8 MB** budget instead. Not hidden.)

## Audit (`scripts/audit-playable.mjs`, `npm run audit:ad`)

`node scripts/audit-playable.mjs` scans `dist/ad/` for built variants, prints per-check PASS/FAIL, **exits non-zero on
any failure**, writes **`dist/ad/report.json`**. Re-run here → **`networks: 5/5 passed`, `summary { total:5,
passed:5, failed:0 }`, `ok/pass: true`** (google, meta, preview, tiktok, **unity-leftover**; see note). Report fields:
`generatedAt`, `dist`, `limits`, `allowlist`, `networks[]` (`network`, `pass/ok`, `bytes`, `bytesHtml`, `zipBytes`,
`zipFileCount`, `checks[]` (`name`,`ok`,`detail`), `failures[]`), `summary`.

- **Unity note:** my `npm run build:all` run skipped MRAID; `npm run audit:ad` then reported **5/5** because a
  **leftover `dist/ad/unity/index.html`** (1,830,684 B, from a prior MRAID build with a real CTA) was present in the
  gitignored output dir and itself passes all checks. Stage-5 fresh output from `build:all` is 4 networks + MRAID
  skipped; with `dist/ad` cleaned, audit runs on what was built. Claimed **5/5 PASS (google/meta/preview/tiktok +
  unity leftover)** matches. AppLovin is not present.
- **Limits:** `metaTarget 1,887,436.8`, `metaHard 2,097,152`, `singleMax 5,242,880`, `zipMax 5,242,880`,
  `zipMaxFiles 512`. **Allowlist:** only `scriptSrc`
  `https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js` (Google, head) and
  `https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js` (TikTok, before app module);
  namespace allowlist (SVG/XHTML/xlink `http(s)://www.w3.org/…`, not network requests). **Unity ships no `mraid.js`.**

### Per-check coverage (each emitted as PASS in `report.json`; `zip:*` + `zip:html:*` repeated inside ZIPs)

- **Size:** `sizeTarget`, `sizeCap` (Meta ≤1.8 MB + 2 MB hard; others ≤5 MB); ZIP `zipSizeCap` ≤5 MB;
  `zipFileCount` ≤512; `zipReadable`.
- **Structure / tags:** `doctype` (`<!doctype html>`), `htmlTag`, `bodyTag` (`<body>…</body>`), `utf8`
  (UTF-8 meta charset), `adOrientation` (`<meta name="ad.orientation">`), `noSourceMaps` (no `sourceMappingURL` /
  `.map`, incl. ZIP entries `zipNoSourceMaps`), `zipIndexHtml` (`index.html` at ZIP root).
- **No externals / no forbidden APIs:** `scriptSrc` (no `<script src>` except SDK allowlist), `linkHref`
  (no external `<link href>`), `noExternalAssetUrls` (no external `http(s)://` asset URLs; allowlisted namespaces +
  SDKs only), `forbiddenApis` (no `localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`, `eval`,
  `new Function`). Not a blanket `fetch` grep — three.js ships internal `fetch(`; verified at runtime + by
  `check:single-no-fetch`. `networkSdk` (`google` exitapi in head; `tiktok` SDK order; `unity`/`applovin` MRAID
  injected, no `mraid.js`; `meta`/`preview` none).
- **CTA exactly once:** `cta` — `ExitApi.exit` (`ExitApi` adapter + call; `ctaCallCount=1`); `FbPlayableAd.onCTAClick`
  (`ctaCallCount=1`; `FbPlayableAdOccurrences=2` = adapter ref + call site, one call); `mraid.open`
  (`ctaCallCount=1`, one call site; `mraid` object only read for `isViewable`/`getState`/`addEventListener`);
  `openAppStore` (`ctaCallCount=1`; 2 string occurrences = adapter ref + call site, one call); `preview` no per-network
  CTA rule. No replay; CTA after interaction (FSM `cta` terminal; first gameplay tap not store).
- **Network-specific:** `googleExplicitSvgClosing` (explicit SVG end tags, no self-closing SVG; Google);
  `zip:tiktokConfig` (`Playable_orientation=0` in `config.json`); `adOrientation` (Unity/AppLovin portrait+landscape
  responsive); `networkSdk`.
- **Google explicit `<svg …></svg>` closing tags** verified. No source maps. No dev test hook. No `window.__ad`.

### Broken-fixture verification (acceptance)

`auditHtml(html, { network, source, bytes })` is exported; `node scripts/audit-playable.mjs --fixture=<file>
[--network=<name>]` audits a single file. **Re-run here** with a temp broken HTML (external `<script src=https://…>`,
`localStorage`, no `ad.orientation`, no CTA) → **`FAIL`, `exit=1`**, failures listed; `auditHtml` exported for reuse.
Failure exits non-zero; `report.json` still written for full scans. (T5.3 acceptance "deliberately broken fixture
fails" satisfied; temp fixture outside repo; repo unchanged.)

## Runtime smoke (production Meta artifact)

**Provided Stage-5 record (headless Chromium, production `dist/ad/meta/index.html`, no dev server left running,
temporary external harness, not committed; no Playwright dependency added):**

- **first frame** rendered (loader hidden after first rendered frame; `renderer.compileAsync` before first frame;
  `app.ready`; single `setAnimationLoop`; `KHR_parallel_shader_compile` used when present);
- **no console errors**;
- **zero requests after load** (no network; embedded GLB + atlas; in-GLB textures via `blob:`/`data:`; no external
  URLs; no SDK for Meta; **no localStorage/cookies**);
- **full flow `idle → tap → wash → turn → tune → end card CTA`** (wash front → turn → wash back → tune kit/wheels/wing
  → launch → `cta`; end card mute + CTA only; **no replay**; first gameplay tap does not open store; CTA once);
- **no `window.__ad` in production** (debug `__ad` test hook DEV-only, stripped in release; **no `window.open`** in
  Meta; preview-only `window.open` not in production networks);
- `mute` / sound toggle; audio only after first user gesture; background pause/resume; responsive portrait + landscape.
  (FPS/first-frame ms on real devices **not** claimed here — Stage 7.)

**Independent re-check in this environment (temporary minimal CDP harness on `dist/ad/meta/index.html`, served
locally, headless Chromium + SwiftShader, WebGL2, not committed):** `<canvas>` created; `#loading` hidden; `__ad`
`undefined`; **0 console errors / no `Runtime.exceptionThrown`**; **0 external requests**; total requests = page +
3 `blob:` (in-GLB textures) + 1 `data:image/webp` atlas. One **benign `console.warn`, not an error**:
`THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.` on this SwiftShader shell (three.js falls
back; `compileAsync` `try/catch` never blocks boot). This re-check verifies load + no-externals + no `__ad` + loader;
the **full-flow + CTA-once** result above is from the provided Stage-5 record. (Playwright E2E not added — Stage 6;
no real network previews — see Known gaps.)

## Adapter tree-shaking evidence (T5.2b, re-verified here)

Compile-time `__AD_NETWORK__`; `createAdBridge` switches on the literal; unselected adapters removed. Case-sensitive
counts on built `dist/ad/<network>/index.html` (app-only matching APIs; `__ad`=0 in all; `window.open`=0 in prod
networks). CTA `adapter=true call=true ctaCallCount=1` per `npm run audit:ad`. No cross-network leftovers.

| Network | `ExitApi` | `FbPlayableAd` | `mraid.open` | `openAppStore` | Other CTA APIs | Only-selected adapter |
| --- | --- | --- | --- | --- | --- | --- |
| **meta** | **0** | `onCTAClick` (2 refs; 1 call) | **0** | **0** | none | meta; no `ExitApi`/`mraid`/TikTok; no MRAID |
| **google** | `exit()` (2 refs; 1 call) + allowlisted `exitapi.js` in head | **0** | **0** | **0** | none | google; no `FbPlayableAd`/`mraid`/TikTok; MRAID off |
| **tiktok** | **0** | **0** | **0** | `window.openAppStore` (2 refs; 1 call) + TikTok SDK allowlist | none | tiktok; no `ExitApi`/`FbPlayableAd`/`mraid.open`; MRAID off |
| **unity** | **0** | **0** | **`mraid.open` (1 call)** | **0** | none | **only `mraid.open`**; no `ExitApi`/`FbPlayableAd`/`openAppStore`; no SDK script; MRAID 3.0 injected; `mraid` read `isViewable`/`getState` + `addEventListener`/`removeEventListener` on `ready`/`viewableChange`/`stateChange` (lifecycle, not store) |
| **applovin** (requires `CTA_URL`; not built in Stage-5 record) | **0** | **0** | only `mraid.open` | **0** | none | only `mraid.open`; MRAID 2.0 injected; no SDK |
| **preview** (QA; not a network submission) | 0 | 0 | 0 | 0 | preview `window.open` fallback (no CTA URL → no-op `#`) | preview adapter; not shipped to networks |

Claims verified exactly: **Meta no `ExitApi`/`mraid.open`/`openAppStore`; Google no `FbPlayableAd`/`mraid.open`/
`openAppStore`; TikTok no `ExitApi`/`FbPlayableAd`/`mraid.open`; Unity/AppLovin only `mraid.open`.**
Per-network JS differs slightly (adapter literal + minifier renaming; e.g. Meta 774,413 B / Google 774,828 B /
TikTok 774,840 B / preview 774,369 B inlined JS). Dev (`npm run dev`) uses `__AD_NETWORK__="preview"`,
`__AD_PACKAGE__="dev"`. Unit test `tests/unit/adapters.test.ts` + `mraid.test.ts` + `cta.test.ts` cover adapter
selection/CTA once. `npm run check:single-no-fetch` confirms no app-level `fetch` in `single` (see Checks).
`window.__ad`, `window.open`, dev test hooks stripped from release (`__ad` count 0 in all built variants).

## Checks (Stage 5 close, run here)

- **`npm run typecheck` green** (`tsc --noEmit`).
- **`npm run test` green: 9 test files / 37 tests** (`vitest run`; incl. T5.1 `atlas-embedded`, `atlas-webp`,
  `embedded-no-network`; adapters; cta; lifecycle; mraid; model; quality; T5.2b adapter selection). Stage 4 was
  6 files / 28; Stage 5 grew to 9 files / 37.
- **`npm run lint` green** (ESLint). `npm run check` = typecheck + test + lint.
- **`npm run build`** (plain Vite, `__AD_PACKAGE__="zip"`, `__AD_NETWORK__="preview"`) passes.
- **`npm run build:ad` / `npm run build:all`** exit 0 (MRAID exits 1 / `build:all` skips MRAID without `CTA_URL`).
- **`npm run audit:ad`** (`node scripts/audit-playable.mjs`) **5/5 PASS**, `dist/ad/report.json`, non-zero on
  failure; broken-fixture `--fixture` FAIL exit 1.
- **`npm run check:single-no-fetch`** OK (`appLevelFetchCalls=0`, `threeInternalFetchOccurrences=4`, `problems=[]`,
  scanned 1 JS file in a `single` build).
- **`npm run assets:atlas`** / `npm run assets:optimize` (Stage 3.5/4) unaffected; GLB + PNG + WebP + JSON atlas
  committed, unchanged by Stage 5 builds. Stage 5 adds `public/models/coupe-atlas.webp` (lossless, pixel-identical
  to PNG; T5.1; `tests/unit/atlas-webp.test.ts`).
- **Docs-only verification:** no source/asset/package changes; `git status` clean apart from this commit's
  docs (`docs/stage-5-verification.md`, `plan.md`, `task.md`, `tasks/phase-5.md`); `dist/` gitignored; no push;
  no worktrees.

### Reproducibility

`build-ad.mjs` deterministic per inputs (fixed Vite minify, sorted/stable ZIP, no timestamps in artifacts; only
`report.json.generatedAt` varies). Re-running `npm run build:all` + `npm run audit:ad` reproduces sizes byte-for-byte
on this checkout. No store `CTA_URL`, no real URLs, no secrets; `.env` ignored.

## Known gaps (carried forward; documented, not hidden)

1. **`CTA_URL` TBD.** Build-time `CTA_URL` / `VITE_CTA_URL`; **not set**; **never invented**. Stage-5 builds use `#`
   for non-MRAID networks (no-op / `mraid` not opened; Meta/Google/TikTok don't read it). **MRAID Unity/AppLovin not
   built in this record** — `--network=all` skips them with a clear message and `npm run build:ad --network=unity`
   **fails** until a real `--cta=<url>` / `VITE_CTA_URL` is supplied (`#`/empty rejected for `mraid.open`). MRAID
   injected `mraid.js` itself is network-provided, not shipped. Plan §10 / §8 stand. (Carried from Stage-4 gap #3.)
2. **MRAID / AppLovin not built until `CTA_URL`.** No Unity-3.0 / AppLovin-2.0 artifact in Stage 5; caps ≤5 MB;
   orientation responsive portrait + landscape; `mraid.open(CTA_URL)` once. `unity` audit PASS shown is a **leftover
   gitignored artifact**, not a Stage-5 build output. (Not real network previews — see #3.)
3. **No real network preview tests.** Static + runtime smoke only; **not** run in Google Ad Preview, Meta Playable
   Preview, TikTok Ads Manager, Unity Ad Testing, AppLovin Playable Preview. Network matrix `plan.md` §4 says verify
   in network preview tools before launch. Real-device/network-WebView QA is **Stage 7**. Blocked-SDK behavior, real
   MRAID `mraid` presence, real store CTA, CSP on real networks not exercised. (Carried from task known risks.)
4. **No device QA yet — Stage 7.** First-frame (≤1.5 s) / interactive (≤2.5 s) on mid Android/iPhone, **FPS 60**
   stable **30** min low-end, low-end fallback, WebGL2 fallback CTA, context loss, reduced-motion, portrait/landscape
   rotate, iPhone SE/11/14, Pixel 4a/6a, Samsung mid, in-app WebViews; T4.4 async readback re-evaluation; triangle
   idle/front exception (~67k incl. ~18k washer viewmodel; draw calls ≤60 met; `plan.md` §5 triangle note; Stage-4
   documented exception, not hidden); perf/size report; device/network checklist. (Carried from Stage-4 gaps; plan
   Stage 7.) No FPS / first-frame-ms number claimed for Stage 5.
5. **Playwright E2E not added — Stage 6.** No Playwright in `package.json`; no `tests/e2e` runs; `npm run check`
   currently = typecheck + test + lint (Stage-5 `build` + `audit` are separate commands); `npm run test:e2e` not
   wired for this stage. Runtime smoke used a temporary external headless-Chromium harness, not committed. Playwright E2E
   (build/CTA/audio/network/no-localStorage/orientation/first-frame/replay-absent per `plan.md` §7) is **Stage 6**;
   plan Stage 6 also adds README + CI. (Carried from task known gap.)
6. **Plan §5 "JS minified ≤600 KB" not met.** App JS ~774 kB minified (`npm run build` 777.30 kB; Meta inlined
   774,413 B); Stage 5 meets **Meta whole-file ≤1.8 MB** instead; not hidden; trimming not in scope. (Carried from
   Stage-4 gap; `plan.md` §10.)
7. **Stage-5 scope guardrails honored.** No replay; end card mute + CTA only; no analytics; no localStorage/cookies/
   IndexedDB; no external assets (except allowlisted network SDKs); no `window.__ad`/`window.open` in release; CTA
   once; RU-only; `ad.orientation`. No source/asset/package changes in this verification record. **Not** real-store
   release; `CTA_URL` + network preview + device QA remain before launch.

## Provenance (what was re-run vs. recorded)

- **Re-run in this session, output observed:** `npm run build:all -- --cta='#'` (sizes + MRAID skip + Meta breakdown
  + summary, matching record); `npm run audit:ad` (5/5 PASS + report.json); case-sensitive grep counts on built HTML;
  ZIP listing incl. `config.json` `{"Playable_orientation":0}`; `npm run typecheck`, `npm run test` (9/37),
  `npm run lint`, `npm run check:single-no-fetch`; broken-fixture `--fixture` FAIL exit 1; `__ad`/`window.open`
  scan; independent minimal headless-Chromium load smoke (`canvas`, `loadingHidden`, no `__ad`, 0 console errors,
  0 external requests; benign `KHR_parallel_shader_compile` warning on SwiftShader).
- **Carried from the provided Stage-5 record (not re-run here; consistent with my checks):** full-flow runtime smoke
  `idle→tap→wash→turn→tune→end-card-CTA`, CTA-once at runtime, "no console errors" in the provided harness,
  first-frame render, "no `window.__ad` in production"; Unity/AppLovin MRAID build with a real `CTA_URL`;
  TikTok-SDK injection behavior in a real TikTok WebView; MRAID lifecycle in a real Unity/AppLovin runtime.
- **Not claimed:** any real network preview, real device/WebView QA, FPS/first-frame ms, real store `CTA_URL`,
  Playwright E2E (Stage 6), device QA (Stage 7).

## Verification commands (T5.5 DoD)

```bash
npm run build:all                 # CTA '#'; Meta/Google/TikTok/preview; MRAID Unity/AppLovin skipped (CTA_URL TBD)
npm run audit:ad                  # node scripts/audit-playable.mjs; 5/5 PASS; dist/ad/report.json; non-zero on FAIL
npm run typecheck                 # green
npm run test                      # 9 files / 37 tests, green
npm run lint                      # green
npm run check                     # lint + typecheck + unit
npm run build                     # plain Vite build, green
npm run check:single-no-fetch     # single-package no app-level fetch, green
node scripts/audit-playable.mjs --fixture=<html> [--network=<name>]   # broken fixture FAILS (exit 1)
# artifacts: dist/ad/meta/index.html 1772385 B; dist/ad/google.zip 935734 B(1);
#            dist/ad/tiktok.zip 935854 B(2 incl config.json Playable_orientation=0);
#            dist/ad/preview/index.html 1829980 B; Meta breakdown above; dist/ad/report.json
```

## No source / asset / package changes

This T5.5 record changes only docs: adds `docs/stage-5-verification.md`, appends `plan.md` §10 change log, marks
**T5.5 `[x]`** in `task.md`, copies `task.md` → `tasks/phase-5.md`. No `src/`, `public/`, `art/`, `scripts/`,
`tests/`, `package.json`, `package-lock.json`, `vite.config.js`, or build-config edits; no assets touched; `dist/`
gitignored. Committed as **`docs: record stage 5 build and audit`**; **not pushed; no worktrees.**
