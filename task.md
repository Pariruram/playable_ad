# Stage 8 / T8.2 — CameraDirector

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.1 (`4fc1823`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`src/core/camera-rig.ts` currently owns AnimationMixer clips, idle CatmullRomCurve3, direct pose application
and `stop()` for finale handoff. `src/app.ts` still computes `startArm`, `azimuth`, tune poses and passes
samplers into `rig.animate`. Move all camera choreography into `src/camera/` and remove camera state from
`app.ts`.

## Checklist

- [ ] **T8.2 — Extract camera director**
  - Create `src/camera/director.ts` and `src/camera/poses.ts`.
  - `CameraDirector` owns camera, look target, mixer/clips/idle, viewport.
  - API:
    - `readonly camera: PerspectiveCamera`
    - `readonly look: Vector3`
    - `setViewport(width, height)`
    - `startIdle(now?)`
    - `play(pose: "intro" | "turn" | "tune0" | "tune1" | "tune2", options?: { reducedMotion?: boolean })`
    - `stop()` (finale takes direct control)
    - `update(dt, now)`
    - `dispose()`
  - Move authored pose data (`startArm`, target look, tune poses, idle amplitude/speed/zoom) to
    `poses.ts`/director constants.
  - `app.ts` must no longer compute `angle`, `zoom`, `look`, `startArm`, `azimuth`, `tunePose`,
    `new Vector3(...)` camera targets, or call `rig.applyView/animate`.
  - `activate` calls `director.play("intro")`; `onTurn` calls `director.play("turn")`; tune `onStage`
    calls `director.play("tune0|tune1|tune2")`; `finale.start(time, director.look)`; `director.stop()`
    before finale.
  - Keep FSM timers/`flow` behavior unchanged; only camera ownership moves.
  - Delete/retire `src/core/camera-rig.ts`; no duplicate camera system.
  - Keep visual framing identical, including reduced-motion instant poses and idle orbit.
  - Acceptance: `rg "angle|zoom|startArm|azimuth|tunePose|rig\\." src/app.ts` only incidental
    UI words; no camera math; typecheck/test/lint/build/E2E; screenshots of intro/turn/tune unchanged;
    size delta ≤5 KB.
  - Commit: `refactor(camera): extract camera director`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- Do not change timings, FSM, wash/tune/finale behavior or visuals.
- `finale` still controls the camera directly after `stop()`; do not run the mixer during launch.
- `setViewport` must preserve the current pose or restart the active clip without jumps.
- Keep the event bus out of this task; no app integration yet.
- If pose equivalence cannot be shown, stop and report exact framing differences.
