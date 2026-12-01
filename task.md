# Stage 3 — Ad layer

Active stage: **3 of 7**  
Plan: `plan.md`  
Previous: Stage 2 complete (`59ffdd8`)  
Rule: **one checklist item = one commit**.

## Context

The playable now has one source and a working flow. Stage 3 adds the network-facing layer:

- one `AdPort` contract;
- adapters for Google, Meta, TikTok, MRAID (Unity/AppLovin) and preview;
- CTA only after gameplay, exactly once;
- MRAID viewability/lifecycle -> pause render and audio;
- no autoplay audio; mute already exists;
- a debug-visible network/viewability state.

`CTA_URL` remains build-time `TBD`; preview may use `#`. MRAID release builds will fail later if it is
missing. Do not add analytics or external requests.

## Checklist

- [x] **T3.1 — Ad contract, globals, preview adapter**
  - `src/ad/bridge.ts`: `createAdBridge(network, ctaUrl): AdPort`.
  - `src/ad/networks/preview.ts`: local preview; opens `CTA_URL` only when it is a real URL, otherwise
    logs and does nothing.
  - `src/ad/globals.d.ts`: types for `window.ExitApi`, `window.FbPlayableAd`, `window.mraid`,
    `window.openAppStore`.
  - Unit-testable pure helpers for "CTA once" and network selection.
  - Acceptance: `npm run typecheck`, `npm run lint`, `npm run build`.
  - Commit: `feat(ad): add ad port and preview adapter`

- [ ] **T3.2 — Google, Meta and TikTok adapters**
  - Google: `ExitApi.exit()`; no fallback redirect.
  - Meta: `FbPlayableAd.onCTAClick()`; no MRAID, no URL.
  - TikTok: `window.openAppStore()`; SDK injected by the build later.
  - Each adapter: `ready`, `isViewable`, `openStore` once, pause/resume listeners, `dispose`.
  - Acceptance: typecheck/lint/build; adapter unit tests assert one call per CTA and no call when the
    API is absent.
  - Commit: `feat(ad): add google meta and tiktok adapters`

- [ ] **T3.3 — MRAID adapter + lifecycle**
  - Wait for `mraid` ready; `mraid.open(CTA_URL)`.
  - `viewableChange` and `stateChange` -> `onPause`/`onResume`.
  - `isViewable()` reflects MRAID when available.
  - `src/ad/lifecycle.ts`: reference-counted holds; pause/resume loop + audio once for any hold.
  - Acceptance: typecheck/lint/build; unit tests for lifecycle holds (ad hidden + page hidden).
  - Commit: `feat(ad): add mraid adapter and lifecycle`

- [ ] **T3.4 — Wire ad bridge into the app**
  - `createApp` creates the bridge, wires `finale.onCta` to `ad.openStore`.
  - Lifecycle pauses the loop and suspends audio; resume restores both.
  - `loop` pause/resume also suspends/resumes audio.
  - `__ad.state()` in dev reports network and viewability.
  - Fallback: if the network API is missing, the CTA stays visible but no redirect happens.
  - Acceptance: dev smoke with preview adapter; CTA called once; mute works; background pause.
  - Commit: `feat(ad): wire network bridge and lifecycle into app`

- [ ] **T3.5 — Stage 3 verification**
  - `docs/stage-3-verification.md`: adapter matrix, dev smoke, unit output, known gaps.
  - Archive `task.md` to `tasks/phase-3.md`.
  - Commit: `docs: record stage 3 ad layer verification`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
# dev smoke: window.__ad.state(), CTA once, mute, background tab
```

## Notes / risks

- Do not call `window.open` in Google/Meta/TikTok production adapters.
- MRAID is injected by Unity/AppLovin; do not ship an `mraid.js` script.
- The Google `exitapi.js` and TikTok SDK are injected by the Stage 5 build, not imported here.
- The CTA must never fire on the first gameplay tap, only from the end-card button.
- `CTA_URL` is unresolved; MRAID open must be a no-op with a clear warning until it is set.
