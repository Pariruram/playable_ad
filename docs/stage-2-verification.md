# Stage 2 verification — promote `dirt` and architecture

Date: 2026-12-02  
Baseline: `7c56415` (`baseline`)  
Stage 2 commits:

- `7e4c3b9` docs: add stage 2 architecture tasks
- `0b5207c` build: add typescript and quality tooling
- `2d3fd1a` feat(core): add app shell and renderer foundation
- `cbdc448` refactor(entities): move car garage and primitives to src
- `67d5de0` refactor(wash): move wash system to typed modules
- `0a30d9a` refactor(ui): move tune finale audio and hud
- `969c84e` feat(app): wire playable fsm and switch root entry
- `0c856e1` refactor: archive meshy runtime and old prototype

## Active source

```text
src/
  main.ts
  app.ts
  config.ts
  content.ts
  types.ts
  audio/{audio,synth}.ts + presets.json
  core/{renderer,loop,camera-rig,assets,events,fsm}.ts
  entities/{primitives,car,garage}.ts
  stages/wash/{atlas,surface-dirt,view-wash,washer,wash-fx}.ts
  stages/tune/tune-panel.ts + tune-panel.css
  stages/finale/{finale,night-road}.ts + finale.css
  ui/{hud,part-art,wash-meter}.ts + styles.css + wash-meter.css
```

`index.html` now loads `/src/main.ts` directly. `vite.config.js` no longer aliases `three` to
`three/webgpu` and no longer imports `legacy/core`. `legacy/` is an archive only.

## Quality gates

```text
> check
> npm run typecheck && npm run test && npm run lint

typecheck: tsc --noEmit
test:      vitest run — no unit tests yet (Stage 6)
lint:      eslint . — clean
```

Build:

```text
dist/index.html                   2.67 kB │ gzip:   1.14 kB
dist/assets/index-I_LX0u8J.css    9.19 kB │ gzip:   3.11 kB
dist/assets/index-C5__kjo9.js   756.15 kB │ gzip: 201.43 kB
✓ built in 180ms
```

The bundle is the WebGLRenderer build (no WebGPU, no Phaser, no Meshy runtime).

## Manual smoke (Chromium dev server)

Tested through the dev-only `window.__ad` hook and real pointer input:

| Step | State | Evidence |
| --- | --- | --- |
| Cold load | `idle`, dirty car, washer visible, mute button | screenshot + `state.phase: "idle"` |
| First tap | `front`, tracker visible | `state.phase: "front"`, `trackerVisible: true` |
| Wash front | `turn`, 50%, turn button visible | `state.phase: "turn"`, `progress: 50`, `turnVisible: true` |
| Turn | `back` | `state.phase: "back"` |
| Wash back | `tune` | `state.phase: "tune"`, `tuneStage: 0` |
| Pick 3 parts | `launch` | `tuneStage: 3`, `finale.running: true` |
| Finale | `cta` | `finale.ctaVisible: true`, `phase: "cta"` |

No console errors after the `setPointerCapture` guard was added. The only earlier error was caused by
synthetic QA pointer events without an active browser pointer; real input is unaffected.

## Known gaps (by design, later stages)

- Network CTA adapters are not implemented yet; the preview CTA does nothing unless `CTA_URL` is set.
- Meta 1.8 MB budget is not met yet: runtime GLB is 1,517,776 B and the JS bundle is 756 KB before
  inlining. Stage 4 optimizes the model and Stage 5 inlines/packages.
- `public/models/coupe-game.glb` is still 1.5 MB; `art/source/coupe.glb` is the 7.3 MB source and is
  outside `public/`.
- No unit or E2E tests yet; Vitest/Playwright are installed but tests are Stage 6.
- `legacy/` is not built. `scripts/prepare-coupe.py` is the reproducible asset pipeline.
- `CTA_URL` is intentionally unresolved (user decision: later).

## Rollback

`git checkout baseline -- .` restores the pre-refactor tree. The Stage 2 commits are isolated and can
be reverted as a group without touching the asset history.
