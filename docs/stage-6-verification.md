# Stage 6 verification — Tests + docs

Date: 2026-12-02  
Previous: Stage 5 complete (`c7ec700`; see `docs/stage-5-verification.md`)  
Stage plan: `task.md` (T6.1–T6.5); `plan.md` Stage 6; README `README.md`; network matrix `docs/network-matrix.md`; CI `.github/workflows/ci.yml`; E2E `tests/e2e/playable.spec.ts` + `playwright.config.ts`.

**Stage 6 is complete.** This is a docs-only verification record; no source, asset, or package changes were made for it.
Budgets reference `plan.md` §5. Build artifacts under gitignored `dist/`, `test-results/` are not committed.

Everything below was produced by re-reading `plan.md`, `task.md`, `README.md`, `docs/network-matrix.md`,
`docs/stage-5-verification.md`, `.github/workflows/ci.yml`, `package.json`, `playwright.config.ts`,
`tests/e2e/playable.spec.ts`, `git log --oneline -12`, and re-running `npm run test` in this checkout on 2026-12-02.
The Stage-6 test/CI/E2E figures match the recorded Stage-6 results; nothing below claims real-network or real-device QA
(see "Known gaps").

## Stage 6 commits

| Task | Commit | Subject |
| --- | --- | --- |
| T6.1 | `59b3bc8` | `test(core): cover fsm progress and content` |
| T6.2 | `c7dd497` | `test(e2e): cover production playable flow` |
| T6.3 | `4b85c1f` | `ci: add full playable check pipeline` |
| T6.4 | `66bc3a4` | `docs: add production readme and network matrix` |
| T6.5 | (this commit) | `docs: record stage 6 test and docs pass` |

Preceding docs commit: `c1a6212` (`docs: add stage 6 tests and docs tasks`). Stage-5 base `c7ec700`
(`docs: record stage 5 build and audit`). No source/asset/package files changed in any Stage 6 commit; T6.1 touches
`src` only via tests under `tests/unit`; T6.2 adds `tests/e2e/`, `playwright.config.ts`, `@playwright/test`, `test:e2e`;
T6.3 adds `.github/workflows/ci.yml`, `check:all`, `format:check`; T6.4 adds `README.md`, `docs/network-matrix.md`.
This T6.5 commit is docs-only (`docs/stage-6-verification.md`, `plan.md`, `task.md`, `tasks/phase-6.md`).

## What Stage 6 added

- **T6.1 — Unit coverage for FSM, progress and content** (`59b3bc8`): Vitest tests for `src/core/fsm.ts`
  (guarded transitions, no illegal moves; `idle → intro → front → turn → turning → back → done → tune → launch → cta`;
  washing only in `front`/`back`; picking only in tune; CTA once; `cta` terminal); wash progress mapping
  (`ENOUGH`, 50/100, baseline; pure helper `src/core/progress.ts` `mapWashProgress` where practical); `src/content.ts`
  keys + RU strings (`text/ru.json`). `src/ad/cta.ts` `createOnce` CTA-once already covered. Deterministic and fast;
  no browser/WebGL; new tests fail if a transition/guard is removed.
- **T6.2 — Playwright E2E for production Meta HTML** (`c7dd497`): `@playwright/test` devDependency; `playwright.config.ts`;
  `tests/e2e/playable.spec.ts`; `test:e2e` script. `npm run build:all` must run first; E2E targets
  `dist/ad/meta/index.html` (`file://`, no dev server). Run `npm run build:all && npm run test:e2e`.
- **T6.3 — CI + aggregate checks** (`4b85c1f`): `.github/workflows/ci.yml`; `npm run check:all`; `npm run format:check`.
- **T6.4 — README + architecture docs** (`66bc3a4`): root `README.md`; `docs/network-matrix.md`; `design.md` unchanged
  (not rewritten; art direction not redesigned).

## Test counts

- **Vitest unit:** `npm run test` = `vitest run`; **12 test files / 60 tests**, all passing.
  - Re-ran in this checkout on 2026-12-02: `Test Files 12 passed (12)`, `Tests 60 passed (60)`.
  - Progression: Stage 4 **6 files / 28**; Stage 5 **9 files / 37**; Stage 6 **12 files / 60** (T6.1 added FSM/progress/
    content coverage; earlier adapter/CTA/lifecycle/MRAID/atlas/model/quality tests retained).
- **Playwright E2E:** `npm run test:e2e` = `playwright test`; `tests/e2e/playable.spec.ts`, single test
  `production Meta playable: no network, full flow, CTA once`, on production `dist/ad/meta/index.html`; one worker;
  `fullyParallel: false`. (Skipped with message if `dist/ad/meta/index.html` is missing — run `npm run build:all`.)
- **Stage-6 record:** Vitest **12 files / 60 tests**; `check:all` = typecheck + **60 tests** + lint + `build:all` +
  `audit:ad` **5/5**; `format:check` passes.

## E2E evidence (Playwright, production Meta artifact)

`tests/e2e/playable.spec.ts` on built `dist/ad/meta/index.html`; headless Chromium; SwiftShader
(`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`); `playwright.config.ts` prefers a locally
installed Chromium (`chromium-1248` / `chromium_headless_shell-1248`; `PLAYWRIGHT_CHROMIUM_EXECUTABLE` override); one
worker; timeout 180 s / expect 20 s; `file://` load, `waitUntil: "load"`. CI runs `npx playwright install
--with-deps chromium` before `test:e2e`. **Two consecutive passes, ~2.1 min each; no flake.**

Per-test evidence (from `tests/e2e/playable.spec.ts` + recorded Stage-6 result):

- **Loader hidden:** `#loading` becomes `hidden` (loader revealed after first rendered frame); `#error` hidden.
- **Canvas present:** `canvas` visible (WebGL2; single `setAnimationLoop`; shader precompile `compileAsync` before first
  frame).
- **No console errors:** no `pageerror`; no `console` messages of type `error`. (A benign
  `THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.` *warning* can appear on SwiftShader; not an
  error; `compileAsync` never blocks boot.)
- **No network:** **zero `http(s)` requests after load**; only `data:`/`blob:`/`file:` (embedded `#ad-car-data` GLB +
  `#ad-atlas-data` lossless-WebP atlas; in-GLB textures via `blob:`/`data:`; no SDK for Meta; no analytics/beacons).
  Provided Stage-6 metric: **no http requests after load**. Also `npm run check:single-no-fetch`.
- **No localStorage writes:** `Storage.prototype.setItem` stubbed counter `__storageWrites`; **0 writes**; no
  localStorage/sessionStorage/cookies/IndexedDB. (Meta build also has no `window.__ad`.)
- **Full flow via real pointer input:** `idle → tap → wash → turn → tune ×3 → end card CTA`.
  - first tap starts game; first gameplay tap does **not** open store;
  - wash front; `#tracker` `aria-valuenow="50"`; `#turn` (force click; infinite attention animation); wash back;
    `aria-valuenow="100"`;
  - `.ad-tune` visible; three tuning choices clicked (kit → wheels → wing); launch; `.store-cta` (end card mute + CTA
    only; **no replay**);
- **CTA stub exactly once:** `FbPlayableAd.onCTAClick` injected via `addInitScript`, counting calls `__ctaCalls`;
  `.store-cta` clicked; **`__ctaCalls === 1`**; `createOnce`; CTA once after interaction. **Provided Stage-6 metric:
  CTA stub exactly once.**
- **Not E2E-tested here / known gaps:** no MRAID CTA without a real `CTA_URL` (MRAID builds skipped); no real network
  preview; no physical device; no audio-before-gesture E2E assertion in this spec (unit/lifecycle + runtime rules cover;
  plan §7 scenario list for Stage 7). See "Known gaps".

## CI / check output

`package.json` scripts (Stage-6 relevant; unchanged sources):

- `npm run typecheck` — `tsc --noEmit` (strict).
- `npm run test` — `vitest run`; **12 files / 60 tests**.
- `npm run test:e2e` — `playwright test`; **run `npm run build:all` first**.
- `npm run lint` — `eslint .`.
- `npm run format` / `npm run format:check` — Prettier write / check (`src/**/*.{ts,css}`, `tests/**/*.ts`,
  `scripts/**/*.mjs`); **`format:check` passes**. **Provided Stage-6 metric.**
- `npm run check` — `typecheck + test + lint`.
- **`npm run check:all`** — `typecheck + test + lint + build:all + audit:ad`. **Green. Provided Stage-6 metric:**
  **typecheck + 60 tests + lint + `build:all` + `audit:ad` 5/5.** `build:all` = `node scripts/build-ad.mjs
  --network=all` (Meta + Google + TikTok + preview; MRAID Unity/AppLovin **skipped** without `CTA_URL`, clear message);
  `audit:ad` = `node scripts/audit-playable.mjs` → `dist/ad/report.json`, **non-zero on FAIL**; **`audit 5/5`** in Stage-6
  record (see `docs/stage-5-verification.md` for artifact sizes/per-check list; leftovers in gitignored `dist/ad` are
  audited too — clean `dist/ad` for a fresh count).
- `npm run check:single-no-fetch` unaffected. (Stage-5; not part of `check:all`.)

CI `.github/workflows/ci.yml` (valid YAML; T6.3 acceptance; `name: CI`; `on: [push, pull_request]`):

- one job `check`, name **full playable check pipeline**, `runs-on: ubuntu-latest`;
- `actions/checkout@v4`;
- `actions/setup-node@v4` with **`node-version: 22`**, `cache: npm`;
- `npm ci` (locked `package-lock.json`);
- `npm run typecheck`;
- `npm run test` (**12/60**);
- `npm run lint`;
- `npm run format:check`;
- `npm run build:all`;
- `npm run audit:ad` (**5/5**);
- `npx playwright install --with-deps chromium`;
- `npm run test:e2e` (uses `dist/ad/meta/index.html` built by `npm run build:all`).

**Provided Stage-6 CI summary:** Node 22, `npm ci`, typecheck, test, lint, `format:check`, `build:all`, `audit:ad`,
Playwright install, `test:e2e`. No push performed; no real network previews; CI itself is not claimed to have run in
this offline record (file valid; local `check:all` + `format:check` + E2E green per metrics).

### Verification commands (T6.5 DoD; `task.md`)

```bash
npm run build:all
npm run audit:ad
npm run test            # 12 files / 60
npm run test:e2e        # after build:all; production dist/ad/meta/index.html
npm run typecheck
npm run lint
npm run format:check
npm run check:all       # typecheck + 60 tests + lint + build:all + audit 5/5
```

## README links

T6.4 added root **`README.md`** ("Car Wash → Tune → Launch — three.js playable ad") and short
**`docs/network-matrix.md`**. README states: what the ad is (wash front → turn → wash back → tune kit/wheels/spoiler →
launch → end card mute+CTA; no replay/analytics/external requests/localStorage/autoplay; RU only); stack; quick start;
commands; network matrix + current artifacts; `CTA_URL` policy; architecture tree; asset pipeline; budgets; QA checklist;
troubleshooting; `dist/ad/report.json`; gitignored `dist/`. `docs/network-matrix.md` cross-links back to `README.md`,
`plan.md`, `docs/stage-5-verification.md`, `docs/stage-4-*`, `docs/stage-3.5-*`, and links `.github/workflows/ci.yml`.
`design.md` / `art/direction.md` art direction unchanged.

Accurate links in `README.md` (root; relative):

- Product/art: [`design.md`](../design.md), [`art/direction.md`](../art/direction.md).
- Plan/tasks: [`plan.md`](../plan.md), [`task.md`](../task.md); archived `tasks/phase-*.md` incl. `tasks/phase-5.md`
  and `tasks/phase-6.md`; `plan.md` §10 change log; stage plan `plan.md` §6 Stage 6; budgets `plan.md` §5; network
  matrix `plan.md` §4.
- Verification docs: [`docs/stage-5-verification.md`](stage-5-verification.md),
  [`docs/stage-4-verification.md`](stage-4-verification.md),
  [`docs/stage-3.5-verification.md`](stage-3.5-verification.md); Stage-4 assets
  [`docs/stage-4-assets.md`](stage-4-assets.md); atlas
  [`docs/stage-3.5-atlas.md`](stage-3.5-atlas.md); wash [`docs/wash-system.md`](wash-system.md); **`docs/stage-6-verification.md`**
  (this Stage-6 record; T6.5 docs-only; `plan.md` §10 references it; `task.md` T6.5 links it; README itself is not
  modified by this record). Stage-4 [`docs/stage-4-performance.md`](stage-4-performance.md) and Stage-5
  [`docs/stage-5-t5.1.md`](stage-5-t5.1.md) are linked from `plan.md` / `docs/stage-4-verification.md` /
  `docs/stage-5-verification.md`, not necessarily from README.
- Network packaging: **[`docs/network-matrix.md`](network-matrix.md)**; `plan.md` §4; `scripts/build-ad.mjs`;
  `scripts/audit-playable.mjs`; `docs/stage-5-verification.md`.
- CI / tests: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml); [`playwright.config.ts`](../playwright.config.ts);
  `tests/e2e/playable.spec.ts`; `tests/unit/`; `package.json` scripts; `npm run check:all`; `npm run format:check`.
- Build config: [`vite.config.js`](../vite.config.js) (`base: ./`; `__AD_PACKAGE__`/`__AD_NETWORK__`; no source maps);
  [`index.html`](../index.html); `tsconfig.json`; `eslint.config.js`; `.prettierrc.json`.
- Commands in README tables: `dev`, `build`, `build:ad`, `build:all`, `audit:ad`, `assets:atlas`, `assets:optimize`,
  `typecheck`, `test`, `test:watch`, `test:e2e`, `lint`, `format`, `format:check`, `check`, `check:all`,
  `check:single-no-fetch`.
- Assets: `art/source/coupe.glb`, `public/models/coupe-game.glb`, `public/models/coupe-atlas.{png,webp,json}`,
  `scripts/prepare-coupe.py`, `scripts/optimize-model.mjs`, `scripts/bake-atlas.py`, `text/ru.json`, `src/content.ts`.
- Source tree listed in README §Architecture (`src/core`, `src/ad`, `src/entities`, `src/stages`, `src/ui`, `src/audio`,
  `scripts`, `tests`, `tests/e2e`, `legacy/` archived not in build).

**Stage-6 links summary:** README → `docs/network-matrix.md`, `docs/stage-5-verification.md` (+ earlier stage docs);
network matrix → README + `plan.md` + `docs/stage-5-verification.md`; CI `.github/workflows/ci.yml`; E2E `tests/e2e` +
`playwright.config.ts`; this record `docs/stage-6-verification.md`. No source/asset/package changes in T6.5.

## Known gaps (carried forward; documented, not hidden)

1. **`CTA_URL` TBD.** Build-time `CTA_URL` / `VITE_CTA_URL`; **not set**; **never invented**; no real store URL in repo;
   `.env` ignored. **MRAID Unity/AppLovin not built** in Stage 6: `npm run build:all` prints `[unity] SKIPPED (MRAID)` /
   `[applovin] SKIPPED (MRAID)`; `npm run build:ad --network=unity|applovin` **exits 1** without a real `--cta=<url>` /
   `VITE_CTA_URL` (empty and `#` rejected; `mraid.open(CTA_URL)` needs a real target). Non-MRAID networks (Google
   `ExitApi.exit()`, Meta `FbPlayableAd.onCTAClick()`, TikTok `window.openAppStore()`) use campaign URL from the ad
   platform; `#` placeholder allowed non-MRAID; CTA still exactly once; blocked/missing SDK no-op warning, no crash;
   MRAID `mraid.js` network-injected, not shipped. **Provided Stage-6 metric: `CTA_URL` TBD so MRAID Unity/AppLovin not
   built.** (`docs/stage-5-verification.md` gap #1/#2; README CTA_URL policy; `docs/network-matrix.md`.)
2. **No real network preview tests.** Not run in Google Ad Preview, Meta Playable Preview, TikTok Ads Manager, Unity Ad
   Testing, AppLovin Playable Preview; blocked-SDK, real `mraid` presence, real MRAID lifecycle, CSP on real networks,
   real store CTA not exercised. Static audit + unit + Playwright E2E on built Meta only. **Provided Stage-6 metric: no
   real network preview tests.** Verify before launch in network preview tools with real `CTA_URL` for MRAID.
3. **No physical-device QA.** No device/WebView QA yet; Stage 7. Not claimed: iPhone SE/11/14, Pixel 4a/6a, Samsung mid,
   low-end Android; Facebook/Instagram/TikTok/Google in-app WebViews; orientation rotate portrait+landscape on real
   hardware; reduced-motion; WebGL2-missing fallback on device; WebGL2 context-loss on device; blocked SDK on device.
   **Provided Stage-6 metric: no physical-device QA.** (`plan.md` §7 scenario list; README QA checklist.)
4. **No replay.** End card = mute + CTA only; no restart; no replay; FSM `cta` terminal; no progression/saves.
   **Provided Stage-6 metric: no replay.** (`plan.md`; README.)
5. **RU only.** `text/ru.json`; no other languages; `<html lang="ru">`; content structured for later languages but not
   enabled. **Provided Stage-6 metric: RU only.** (`plan.md`; README; `src/content.ts`.)
6. **First-frame timing not benchmarked on mid device.** First frame ≤1.5 s mid mobile and interactive ≤2.5 s are
   *targets*; mechanism in place (`renderer.compileAsync` before first frame; loader hidden after first rendered frame;
   no `KHR` requirement; single `setAnimationLoop`; adaptive DPR 1.65→1.0); **no ms number claimed**; no FPS number
   claimed; device timing = Stage 7. **Provided Stage-6 metric: first-frame timing not benchmarked on mid device.**
   (`docs/stage-4-verification.md`; `docs/stage-5-verification.md`.)
7. **E2E uses SwiftShader.** Headless Chromium software WebGL (`--use-angle=swiftshader
   --enable-unsafe-swiftshader --ignore-gpu-blocklist`); one worker; no real GPU; slower; two consecutive passes ~2.1
   min each; no claimed real-device rendering; benign `KHR_parallel_shader_compile` warning possible; not real network.
   **Provided Stage-6 metric: E2E uses SwiftShader.** (`playwright.config.ts`; `docs/stage-5-verification.md`.)
8. **Carried Stage-4/5 rendering notes.** Draw calls ≤60 met; triangles ≤50k during gameplay but idle/front exception
   ~67,133 (~+18k washer viewmodel; documented not hidden); T4.4 async `readRenderTargetPixelsAsync` **deferred** (sync
   330 ms readback); `CTA_URL`; no device QA. Not changed by Stage 6.
9. **Scope guardrails honored.** No analytics; no replay; no localStorage/cookies/IndexedDB; no external requests
   (except allowlisted Google `exitapi.js` + TikTok `playable-sdk.js` + network-injected `mraid.js`); no `window.open`
   prod; no `window.__ad`; no `eval`/`new Function`; no source maps; no autoplay; no `window.open` first-tap; CTA once;
   `ad.orientation`; UTF-8; `<!doctype html>` + `<html>/<body>`; RU-only; `format:check` excludes docs; dist/test
   artifacts gitignored. **Not real-store release; `CTA_URL` + network preview + device QA remain before launch.**

## JS-budget exception (plan §5 "JS minified ≤600 KB" not met; whole-file Meta budget met)

**Provided Stage-6 metric: JS minified ~776 KB exceeds the internal plan target 600 KB, but Meta single HTML
1,772,554 B is under the binding 1.8 MB cap.**

- **plan §5 "JS minified ≤600 KB" is NOT met.** App JS minified is **~776 KB** (Stage-6 metric); recorded breakdowns:
  Meta inlined app JS **~774 kB** (Stage-5 Meta **774,413 B**; per-network ~774 kB + adapter literal/minifier variance;
  Meta 774,413 / Google 774,828 / TikTok 774,840 / preview 774,369 B inlined JS); `npm run build` JS **~777 kB**
  (Stage-4 **777.30 kB** / 207.62 kB gzip; Stage-3.5 774.91 kB / 206.65 kB gzip). **Not hidden; not trimmed for Stage
  6; no source changes.** (`docs/stage-5-verification.md` known gap #6; `docs/stage-4-verification.md`; README budgets
  "JS minified ≤600 KB target (known gap…)"; `docs/network-matrix.md`.)
- **The binding budget is Meta single self-contained HTML ≤1.8 MB, which IS met.** `dist/ad/meta/index.html`
  **1,772,554 B** (Stage-6 metric; Stage-5 recorded 1,772,385 B) vs target **≤1.8 MB = 1,887,436.8 B**; hard **2 MB =
  2,097,152 B**; **build hard-stops exit 1 above 1.8 MB** (not triggered); audit `sizeTarget` + `sizeCap`; headroom
  ≈ +115,051.8 B to 1.8 MB, ≈ +324,767 B to 2 MB. Meta whole-file budget is what's enforced; **JS-minified ≤600 KB is
  not required for Meta packaging** because the whole-file budget already passes; `npm run audit:ad` checks artifact
  size, not a separate 600 KB JS gate. (README: "JS minified … known gap; whole-file Meta ≤1.8 MB is what's enforced.")
- **Other packaging budgets (unaffected, still met):** Google/TikTok ZIP ≤5 MB compressed ≤512 files; Unity/AppLovin
  single ≤5 MB (not built w/o `CTA_URL`); GLB raw ≤800 KB (`public/models/coupe-game.glb` 701,908 B); `plan.md` §5.
- **Stage-6 verdict:** **JS-budget exception explicitly recorded**: JS ~776 KB > 600 KB internal target, but binding
  Meta single-file **1,772,554 B ≤ 1.8 MB** cap met; **not hidden**; future trimming/Stage-7 not claimed.

## No source / asset / package changes

This T6.5 record changes only docs: adds **`docs/stage-6-verification.md`**; appends `plan.md` §10 change log
(**Stage 6 complete**); marks **T6.5 `[x]`** in `task.md`; copies `task.md` → **`tasks/phase-6.md`**. No `src/`,
`public/`, `art/`, `text/`, `scripts/`, `tests/`, `package.json`, `package-lock.json`, `vite.config.js`,
`playwright.config.ts`, `.github/workflows/ci.yml`, `README.md`, `docs/network-matrix.md`, `design.md`, or other
source/asset/package edits; no assets touched; `dist/` + `test-results/` gitignored. Committed as
**`docs: record stage 6 test and docs pass`**; **not pushed; no worktrees.** `npm run test` re-run here: **12/60
passing**; no dirty source/asset/package files introduced by this record.

## Provenance (what was read vs. recorded)

- **Read in this checkout:** `plan.md`, `task.md`, `README.md`, `docs/network-matrix.md`, `docs/stage-5-verification.md`,
  `.github/workflows/ci.yml`, `package.json`, `playwright.config.ts`, `tests/e2e/playable.spec.ts`, `tasks/`,
  `.gitignore`, `git log --oneline -12`, `git status`. 
- **Re-run here, output observed:** `npm run test` → **12 passed (12) / 60 passed (60)**. 
- **Provided Stage-6 record (not re-run here; consistent with reads):** two consecutive Playwright passes ~2.1 min
  each; no http requests after load; CTA stub exactly once; no localStorage writes; no console errors; `check:all`
  typecheck + 60 tests + lint + `build:all` + `audit:ad` 5/5; `format:check` passes; CI steps; Meta single HTML
  **1,772,554 B**; JS minified **~776 KB**; known gaps incl. `CTA_URL` TBD → MRAID Unity/AppLovin not built; no real
  network previews; no physical-device QA; no replay; RU only; first-frame timing not benchmarked on mid device; E2E
  SwiftShader. **Not claimed:** real network previews, real device QA, real `CTA_URL`, FPS/first-frame-ms on device,
  CI execution in this offline record.
