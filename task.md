# Stage 5 — Build + audit

Active stage: **5 of 7**  
Plan: `plan.md`  
Previous: Stage 4 complete (`e730c78`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one checklist item = one commit**.

## Context

Stage 4 result: GLB 701,908 B; JS 777.30 kB / 207.62 kB gzip; atlas PNG 80,682 B;
draw calls 37 idle/front, 26 turn; tests 28/28.

Stage 5 turns the app into network packages:

- one self-contained HTML for Meta / Unity / AppLovin;
- a ZIP (or inline HTML) for Google, with `exitapi.js`;
- a TikTok ZIP with `config.json` and the TikTok SDK;
- no external assets, no localStorage, no autoplay sound, CTA exactly once;
- a build-time audit that fails on regressions.

`CTA_URL` remains **TBD**. Meta/Google/TikTok do not need it; MRAID (Unity/AppLovin)
must fail the build until it is provided.

## Checklist

- [x] **T5.1 — Embedded runtime assets + build defines**
  - Add `#ad-atlas-data` support to `loadAtlasCoverage()` (base64/data URI) alongside the existing
    `#ad-car-data`.
  - Add `__AD_PACKAGE__` (`single` | `zip` | `dev`) build define. In `single`, the network `fetch`
    paths in `assets.ts` / atlas loader must be tree-shaken; in `zip`/dev they stay.
  - Generate a lossless WebP coverage variant for the Meta single build:
    `public/models/coupe-atlas.webp` ≈ 37.6 KB (PNG 80.7 KB). Keep PNG for ZIP/dev.
  - `vite.config.js` defines `__AD_PACKAGE__` from `process.env.AD_PACKAGE` (dev = `dev`).
  - Acceptance: dev still loads PNG; a temporary embedded HTML (or build harness) loads GLB + WebP
    with zero network requests; typecheck/test/lint/build.
  - Commit: `feat(build): support embedded car and atlas assets`

- [x] **T5.2 — `scripts/build-ad.mjs` single/ZIP pipeline**
  - Build with Vite to a temp dir, then inline JS/CSS/GLB/atlas into one HTML.
  - Network variants:
    - `google`: exitapi script in head; ZIP with `index.html`;
    - `meta`: single HTML, no external refs;
    - `tiktok`: single HTML/ZIP + `config.json` (`Playable_orientation: 0`) + TikTok SDK before
      the app script;
    - `unity` / `applovin`: single HTML, MRAID injected by network, no SDK script;
    - `preview`: local HTML for QA.
  - Output `dist/ad/<network>/index.html` and `dist/ad/<network>.zip` where applicable.
  - `--network`, `--cta`, `--package` flags. `--cta` defaults to `#`; MRAID build must fail without
    a real URL. Meta/Google/TikTok ignore the URL.
  - Add scripts: `build:ad`, `build:all`.
  - Acceptance: each build succeeds; Meta single HTML size reported; no external refs except
    Google/TikTok SDK allowlist.
  - Commit: `build(ad): add network single-file and zip pipeline`

- [x] **T5.2b — Tree-shake network adapters per build**
  - T5.2 output still contains all adapter strings: Meta bundle has `ExitApi`, `FbPlayableAd`,
    `openAppStore`; this risks Meta review (MRAID/other-network code) and bloats the single file.
  - Add compile-time `__AD_NETWORK__` define (`vite.config.js` from `VITE_AD_NETWORK`, dev =
    `preview`), switch `createAdBridge` on that literal, and update `app.ts`/tests.
  - Verify per network:
    - Meta: no `ExitApi`, no `mraid.open`, no `openAppStore`;
    - Google: no `FbPlayableAd`, no `mraid.open`, no `openAppStore`;
    - TikTok: no `ExitApi`, no `FbPlayableAd`, no `mraid.open`;
    - Unity/AppLovin: only `mraid.open`.
  - Acceptance: `npm run build:ad` per network; grep evidence; typecheck/test/lint/build.
  - Commit: `build(ad): tree-shake network adapters per build`

- [ ] **T5.3 — `scripts/audit-playable.mjs`**
  - Per network, check:
    - size cap: Meta ≤1.8 MB target (hard 2 MB), others ≤5 MB; ZIP ≤512 files;
    - single HTML has no `<script src>`/`<link href>` except the network SDK allowlist;
    - no external `http(s)://` asset URLs; Google exitapi/TikTok SDK explicitly allowlisted;
    - no `localStorage`/`sessionStorage`/`document.cookie`/`indexedDB`/`eval`/`new Function`;
    - CTA call present exactly once (`ExitApi.exit`, `FbPlayableAd.onCTAClick`, `mraid.open`,
      `openAppStore`);
    - `ad.orientation`, UTF-8, doctype/html/body, no source maps;
    - Google explicit closing tags for inline SVG.
  - A runtime network check (no requests after load) is preferred; use the in-app browser/Playwright
    only if it stays deterministic.
  - Failure must exit non-zero; write `dist/ad/report.json`.
  - Acceptance: audit passes the built variants; deliberately broken fixture fails.
  - Commit: `build(ad): add playable compliance audit`

- [ ] **T5.4 — Build all variants + package report**
  - Run `build:all` with `CTA_URL` placeholder for non-MRAID; MRAID either skipped with a clear
    reason or built with a supplied URL.
  - Record sizes: Meta HTML, Google ZIP, TikTok ZIP, Unity/AppLovin HTML.
  - If Meta >1.8 MB, stop and report the exact components; do not silently relax the budget.
  - Acceptance: artifacts + `report.json`; full-flow smoke on the Meta/preview HTML.
  - Commit: `build(ad): package all network variants`

- [ ] **T5.5 — Stage 5 verification**
  - `docs/stage-5-verification.md`: commands, artifact sizes, audit output, runtime smoke, known
    gaps (`CTA_URL`, device previews, Playwright E2E).
  - Archive `task.md` to `tasks/phase-5.md`; update `plan.md` change log.
  - Commit: `docs: record stage 5 build and audit`

## Verification commands

```bash
npm run build:ad -- --network=meta --cta=#
npm run build:ad -- --network=google --cta=#
npm run build:ad -- --network=tiktok --cta=#
npm run build:all
node scripts/audit-playable.mjs
```

## Notes / risks

- Meta single HTML is tight. PNG atlas -> WebP saves ~43 KB; keep it lossless.
- `three` loaders contain internal `fetch` strings; audit by **runtime network requests** and external
  URLs, not by a blanket `fetch` grep.
- Do not ship `window.__ad`, preview `window.open`, or dev tests in release HTML.
- MRAID needs a real `CTA_URL`; never invent one.
- One writer per file; no two subagents editing `package.json` or `app.ts` concurrently.
