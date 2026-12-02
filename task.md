# Stage 8 / T8.5 — FinaleStage + split finale

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.4 (`e29ffe9`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`src/stages/finale/finale.ts` (320 lines) mixed scene construction, night road, smoke, end-card DOM,
lighting/fog, camera choreography, timeline, audio calls and CTA. Split into a controller plus focused
view modules. `night-road.ts` already exists and must not change visually.

## Checklist

- [x] **T8.5 — Split finale stage and views**
  - Create `src/stages/finale/lighting.ts`:
    - day `#263747` to night `#08182f`; fog `FogExp2(night, 0.0145)` created when `outside > 0.09`;
    - key `3 -> 1.05`, rim `2.6 -> 2.1`, hemi `1.35 -> 0.44`, environmentIntensity `0.78 -> 0.42`;
    - snapshot + `restore()` of background/fog/intensities; never dispose app lights.
  - Create `src/stages/finale/smoke.ts`:
    - 128x128 canvas texture (12 radial blobs, exact stops/angles), `InstancedMesh`
      `PlaneGeometry(1,1)` x92, `MeshBasicMaterial "#b9dcf8"` opacity `0.34`, `DoubleSide`,
      `depthWrite:false`, `DynamicDrawUsage`, `frustumCulled=false`, `renderOrder=6`;
    - `emit(time, dt, z)` window `0.96 < time < 2.67`, interval `0.022`, exact puff params;
      `update(dt, camera)` exact integration, billboard, `rotateZ(rot + age*0.63)`, compaction;
      `reset()`; `dispose()` (scene remove + geometry/material/texture dispose).
  - Create `src/stages/finale/end-card-view.ts`:
    - `.end-card` + `.store-cta` button with `t("game.drive")`, `preventDefault`;
    - `show()`, `hide()`, `dispose()`; CTA fires at most once, emits `finale:cta`;
    - keep `finale.css`, class names and reduced-motion CSS.
  - Create `src/stages/finale/finale-stage.ts` (`createFinaleStage`):
    - owns `begin/done/screeched/distance`, `from`, `aimFrom`, camera path/shake/drift/lookAt,
      garage open/shadow, car z/drift, `roll`, lighting apply, audio rev/unlock/garage/cruise;
    - use `TIMING.finale` (3860 ms) instead of hard-coded `3.86` (same value);
    - `start(time, look?)`, `update(now)`, `exit()`, `reset()`, `dispose()`,
      `state()` with the exact `__ad.finale` shape;
    - on end: show end-card, `audio.cruise()`, cue `win_jingle` 0.38, `onEnd`;
    - `tire_screech` via `audio:cue` (0.53, 1.03); `win_jingle` via `audio:cue`;
      keep `audio.unlock/garage/rev/cruise` direct (module untouched).
  - Harden `night-road.ts`: add `dispose()` and `reset()` only; construction/visuals byte-identical.
  - Rewire `app.ts`:
    - `createFinale` to `createFinaleStage`; same `start(performance.now(), director.look)` order
      after `flow.dispatch("tuneDone")` then `director.stop()`;
    - remove `onCta`; listen `finale:cta` to `ad.openStore()` (still CTA-once via ad bridge);
    - `finale.update(time)` and `finale.state()` unchanged;
    - `finale.dispose()` in app dispose before `scene.clear()`;
    - keep `onEnd` to `flow.dispatch("launchDone")`.
  - Delete `src/stages/finale/finale.ts`; no shim.
  - Do not change `src/audio/`, camera director, ad networks, flow, quality, hero/garage, shaders.
  - Acceptance: typecheck/test/lint/build/E2E; night scene, smoke, garage, camera path, end card,
    CTA-once visually identical; no resource leaks; size delta reported.
    Never remove working code/features/visuals to fit the size number.
  - Commit: `refactor(finale): split finale stage and views`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- Camera is under finale direct control after `director.stop()`; do not restart the director.
- `camera.far = 205`; snapshot and restore on `exit`/`dispose`.
- Exact timeline: `1.13`, `1.33`, `0.96`, `2.67`, `0.93`, `1.45`, `0.18/1.12`, `66`, `234`, `25`,
  `2.8`, `5.55`, `11.1`, `30`, `0.19`, `0.075`, `0.022`, `dt` clamp `0.055`, `3.86`.
- `nightRoad` clones share geometry/materials: dispose once on the originals.
- End-card is appended to `hud.root`; remove it on dispose.
- Do not emit per-frame bus events. `finale:cta` only on click.
- E2E asserts `.store-cta` click leads to CTA stub once.
