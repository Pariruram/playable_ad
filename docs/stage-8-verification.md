# Stage 8 — Architecture verification

Status: **complete** (2026-12-02)  
Baseline: Stage 7 (`5e699d1` + `32797b7`)  
Scope: typed event bus, shader extraction, camera director, stage/controller/view split, thin
composition root. Audio/Foley and Meta asset optimization stay deferred.

## Commits (one item, one commit)

| Item | Commit | Result |
|---|---|---|
| T8.0 | `c85ceb8` | Typed global event bus + 15 tests |
| T8.1 | `4fc1823` | 17 `.glsl` files, `?raw`, `defines` replace `${}` |
| T8.2 | `416a5df` | `CameraDirector` + `poses.ts`, `camera-rig.ts` removed |
| T8.2 fmt | `d5f374f` | Prettier for bus files |
| T8.3 | `28d4754` | `StrokeInput` + `WashStage` |
| T8.4 | `e29ffe9` | `TuneStage` + `TunePanelView` + `parts.ts` |
| T8.5 | `ab44f09` | `FinaleStage` + `smoke` / `end-card-view` / `lighting` |
| T8.6 | `5d89c05` | `build-washer-model` + `washer-view` |
| T8.7 | `5a8024d` | `wash-overlay-view` + `wash-particles` |
| T8.8 | `9e1fd58` | `create-app` / `game-app` / `flow` / `input` / `viewport` / `wiring` / `debug` |
| T8.9 | `377455e` | Tests, size report, archive |
| T8.10 | `b540d49` | `WashStage`/`FinaleStage` conform to `Stage`; camera + stage-contract tests |

Docs commits: `3e2bf52`, `f19dc7f`, `d42a2aa`, `cceecf7`, `6dc7e43`, `6abbd7f`, `fe8e20c`,
`9d79578`, `f987f38`, `b0ac6ee`.

## Target tree (as built)

```text
src/
  main.ts
  app.ts                      # 2-line barrel: createApp + App
  app/
    create-app.ts             # platform composition (renderer/scene/lights/hero/ad/hud/FSM)
    game-app.ts               # stages, input, wiring, frame, loop, lifecycle, dispose
    flow.ts                   # FSM + intro/turn/shine timers + flow:change
    events.ts                 # GameEventMap, createEventBus, gameBus
    input.ts                  # StrokeInput + idle Space/Enter + audio unlock
    viewport.ts               # resize + adaptive pixel ratio
    wiring.ts                 # discrete event routing (flow/hud/audio/camera/finale)
    debug.ts                  # dev-only __ad
  camera/
    director.ts, poses.ts
  input/
    stroke-input.ts
  stages/
    wash/  wash-stage.ts, build-washer-model.ts, washer-view.ts,
           wash-overlay-view.ts, wash-particles.ts, web-fx composition,
           surface-dirt.ts, view-wash.ts, atlas.ts, shaders/*.glsl
    tune/  tune-stage.ts, tune-panel-view.ts, parts.ts
    finale/ finale-stage.ts, night-road.ts, smoke.ts, end-card-view.ts, lighting.ts
  core/ audio/ entities/ ui/ ad/     # unchanged ownership (audio untouched)
```

`src/app.ts` is **2 lines**; no gameplay, DOM, canvas, FSM or audio logic lives there.

## Event bus

`src/app/events.ts` owns `GameEventMap` and `createEventBus()` (`on`/`once`/`emit`/`clear`,
snapshot dispatch, dedupe, unsubscribe during emit, first-error rethrow). Per-frame updates stay
direct calls; the bus carries only discrete events:

`input:tap`, `input:stroke`, `wash:progress`, `wash:half`, `wash:done`, `tune:stage`, `tune:pick`,
`tune:mount`, `tune:done`, `finale:cta`, `audio:cue`, `flow:change`, `ad:pause`, `ad:resume`.

`flow:change` is emitted by the flow controller for every successful transition. `AudioPort.snd` is
only reached through the single `audio:cue` router in `app/wiring.ts`; `unlock`/`hose`/`garage`/`rev`/
`cruise` remain direct port calls by design.

## Shaders

All wash GLSL lives in `src/stages/wash/shaders/` (17 files) and is imported with `?raw`. `${BATCH}`,
`${factor}`, `${size}` and `${n}` were replaced by `ShaderMaterial.defines` (`BATCH`, `FACTOR`, `SIZE`,
`N`). `pack16`/`unpack16` exist only in `pack.glsl` and are concatenated ahead of `reduce.frag`.
PBR `onBeforeCompile` patch order is unchanged:
`begin_vertex` → `color_fragment` → `roughnessmap_fragment` → `metalnessmap_fragment` →
`lights_physical_fragment` (clearcoat patch targets `lights_physical_fragment`).
`customProgramCacheKey` stays `"surface-dirt-webgl-v1"`.

No shader strings remain in TypeScript. `Select-String` over `src/**/*.ts` for
`gl_Position|gl_FragColor|sampler2D|varying |uniform |attribute ` returns only two pre-existing
comments in `src/entities/car.ts` about the attribute API.

## Stage contract

`WashStage` and `FinaleStage` implement `src/types.ts` `Stage` (`enter`/`update(dt, now)`/`exit`/
`reset`/`dispose`); `TuneStage` already did. `FinaleStage.update` now takes `(dt, now)` (dt unused)
and keeps `start(time, look?)` because the app seeds `director.look`. `WashStage.update`'s third
`isWashing` argument is optional and defaults to the injected port, so the app calls the two-argument
`Stage` form. `tests/unit/camera-director.test.ts` covers pose/idle/stop/viewport behavior and
`tests/unit/stage-contract.test.ts` proves compile-time assignability of both stages to `Stage`.
`WashStage`, `TuneStage`, `FinaleStage` and `StrokeInput`/end-card accept an optional injected
`EventBus` (default `gameBus`); `game-app.ts` passes its bus, so stages are fake-bus ready.

## Behavior preservation

- Camera poses verified bit-identical during T8.2 (temporary harness, removed before commit).
- Wash keeps `RADIUS 0.57`, `HARDNESS 0.69`, `RADIUS*1.4`, `RADIUS*0.23`, 7 px/64 subdivisions,
  330 ms readback with `needsRead` bypass, `ENOUGH 0.9`, `mapWashProgress`, sweep-before-half,
  `dirt.finish` before done.
- Tune keeps `DROP_MS 690` (`TIMING.tuneDrop`), spring `0.77/2.3/-0.1/0.23`, flash 390 ms,
  camera `TIMING.tuneStage 720`, pick guards and one pick per stage.
- Finale keeps the full timeline (`1.13`, `1.33`, `0.96`, `2.67`, `0.93`, `1.45`, `0.18/1.12`,
  `66`, `234`, `25`, `2.8`, `5.55`, `11.1`, `30`, `0.19`, `0.075`, `0.022`, `3.86`), smoke pool 92,
  `renderOrder 6`, garage open, direct camera control after `director.stop()`, `camera.far 205`
  (restored on exit/dispose), CTA once.
- Washer keeps mesh/merge construction, materials, nozzle anchor, drip math, `autoClear`/`clearDepth`.
- Wash FX keeps `renderOrder 4`, `count 84`, `#a6efff`/`0.83`, exact RNG order, `dt` clamp `0.045`,
  `emit 0.022`, density 7, projection through `innerWidth/innerHeight` in CSS pixels.
- No `src/audio/`, shader, asset, ad-network or FSM-transition changes.

## Verification

```text
npm run typecheck      PASS
npm run test           PASS  16 files / 95 tests
npm run lint           PASS
npm run build          PASS  dist JS 787.28 kB (gzip 211.59 kB)
npm run build:all      PASS  meta / google / tiktok / preview
npm run audit:ad       PASS  4/4 networks
npm run test:e2e       PASS  1 test / ~2.1 min
npm run check:all      PASS
```

E2E (SwiftShader, Meta build) covers: no network requests, no localStorage, no audio before gesture,
intro → wash front → turn → wash back → 100 → tune ×3 → night launch/smoke → end card → `.store-cta`
CTA exactly once, no console/page errors.

## Size report

| Artifact | Stage 7 baseline | Stage 8 | Delta |
|---|---|---|---|
| `dist` JS | 776.01 kB | 787.28 kB | **+11.27 kB** |
| `dist` JS gzip | 207.28 kB | 211.59 kB | **+4.31 kB** |
| Meta single HTML | 1,772,764 B | 1,784,035 B | **+11,271 B** |
| Google HTML | 1,830,911 B | 1,842,182 B | +11,271 B |
| TikTok HTML | 1,830,938 B | 1,842,209 B | +11,271 B |
| Google ZIP | 935,846 B | 940,208 B | +4,362 B |
| TikTok ZIP | 935,965 B | 940,329 B | +4,364 B |

The Stage 8 internal guard was `+5 KB`; the refactor is **~+11 kB** because extracting modules and
adding disposal/hooks costs real bytes. Per explicit direction, **no working code, feature, effect,
asset or visual was trimmed to fit the number**. The binding Meta target
(1,887,436 B / 1.8 MiB) still passes with ~100 KB headroom. Final optimization is deferred.

## Known gaps (unchanged)

- T7.4 manual device/network QA remains open; `docs/qa-checklist.md` is unsigned.
- No real `CTA_URL`; MRAID builds not produced.
- Audio/Foley for Meta was explicitly postponed.
- Meta asset-size optimization explicitly deferred.
- E2E runs on SwiftShader; no physical-device FPS/first-frame measurement.
- No replay; RU-only copy.
