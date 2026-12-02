# Stage 8 / T8.8 — GameApp composition root

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.7 (`5a8024d`)  
Subagent model: **`opencode/seaglass-alpha-free`** (free limit reached; controller implemented)  
Rule: **one task item = one commit**.

## Context

`src/app.ts` was still a 425-line composition + runtime god object: renderer/scene/platform, stages,
pointer/keyboard, FSM timers, resize/quality, debug, loop, lifecycle and disposal all in one file.
Split it into a platform composition root, a game runtime, a flow/timing controller, input routing,
viewport, event wiring and dev debug.

## Checklist

- [x] **T8.8 — Add game app composition root**
  - `src/app.ts` becomes a 2-line barrel: `createApp` + `App` re-export. No gameplay logic.
  - `src/app/create-app.ts`:
    - renderer handle/canvas, scene `#263747`, PMREM/RoomEnvironment (`0.04`), environment
      intensity `0.78`, hemi/key/rim (`1.35/3/2.6`), `CameraDirector`, garage, hero, audio,
      ad bridge, `#ui` HUD, FSM, reduced-motion query;
    - returns `createGameApp(platform)`.
  - `src/app/game-app.ts`:
    - builds `WashStage` (await), `FinaleStage`, `TuneStage`;
    - owns input routing, event wiring, single `frame`, loop, lifecycle, debug, compile, dispose;
    - frame order preserved: director update -> flow tick -> intro/turn/shine callbacks ->
      tune update -> wash update -> `audio.hose` -> finale update -> `renderer.info.reset` ->
      main render -> `wash.render` -> adaptive sample -> first-frame ready.
  - `src/app/flow.ts` (`createFlowController`):
    - wraps `createFlow`, emits `flow:change`;
    - owns `introAt`/`turnAt`/`cleanAt` and timed `introDone`/`turnDone`/`shineDone`;
    - preserve `TIMING.intro`, `TIMING.turn`, reduced `1`/`460`, `TIMING.shine=640`,
      `1830` shine handoff, `progress === 1`.
  - `src/app/input.ts` (`createInputRouter`):
    - `StrokeInput` wiring, idle Space/Enter, one-shot audio unlock, first-tap/cancel bookkeeping,
      `StrokeInput.endStroke` on wash completion, removal of every listener on dispose.
  - `src/app/viewport.ts` (`createViewport`):
    - resize listener, pixel-ratio cap/adaptive `quality.sample`, director viewport,
      wash `invalidateRead` on front/back, disposal.
  - `src/app/wiring.ts` (`wireGameEvents`):
    - `wash:half`/`wash:done` -> end stroke, hose off, flow dispatch, HUD, cue;
      `audio:cue` -> `audio.snd`; turn/mute; `finale:cta`; tune stage/mount/done
      (`tuneDone` -> `director.stop` -> `finale.start`); one disposer.
  - `src/app/debug.ts`: dev-only `__ad` install, stripped in release.
  - Do not change stages, camera, audio module, ad networks, FSM transitions, shaders, assets.
  - Acceptance: `app.ts` 2 lines; no gameplay in it; check/build/E2E green; full flow and CTA
    identical; size delta reported; no features trimmed.
  - Commit: `refactor(app): add game app composition root`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `tune` is routed by `TuneStage` events; hero mount stays a composition callback.
- Flow timings are unchanged; `flow:change` is now emitted for every successful transition.
- `input.stroke.active`/`lastScreen` stay live for the intro first-tap and hose gating.
- Dispose order: lifecycle, loop, director, ad, wiring, input, viewport, finale, wash, HUD,
  tune, audio, flow, renderer, canvas, scene, bus.
- No per-frame bus events.
