# Phase 8 — Architecture refactor archive

Archived: 2026-12-02  
Plan: `plan.md` §3.7  
Verification: `docs/stage-8-verification.md`

## Items

- [x] **T8.0 — Typed event bus** (`c85ceb8`)
  - `src/app/events.ts`: `GameEventMap`, `createEventBus`, `gameBus`; 15 unit tests.
  - `src/core/events.ts` removed (unused).

- [x] **T8.1 — Extract shader sources** (`4fc1823`)
  - 17 `.glsl` files under `src/stages/wash/shaders/`, imported with `?raw`.
  - `${BATCH}`/`${factor}`/`${size}`/`${n}` replaced with `defines`; `pack.glsl` concatenated.

- [x] **T8.2 — Camera director** (`416a5df`, fmt `d5f374f`)
  - `src/camera/director.ts` + `poses.ts`; `src/core/camera-rig.ts` removed.
  - Pose-equivalence verified bit-for-bit; finale handoff via `stop()`.

- [x] **T8.3 — Stroke input + wash stage** (`28d4754`)
  - `src/input/stroke-input.ts` (screen points, 7 px / 64 cap, exact pointer semantics).
  - `src/stages/wash/wash-stage.ts` owns dirt/view/fx/meter + wash state/scoring/timers.
  - `wash:*` events; app 694 → 422 lines.

- [x] **T8.4 — Tune stage + view** (`e29ffe9`)
  - `parts.ts`, `tune-panel-view.ts`, `tune-stage.ts`; panel deleted.
  - 690 ms drop via `TIMING.tuneDrop`, `tune:*` + `audio:cue`.

- [x] **T8.5 — Finale split** (`ab44f09`)
  - `finale-stage.ts`, `smoke.ts`, `end-card-view.ts`, `lighting.ts`; `finale.ts` deleted.
  - `night-road.ts` gained `reset`/`dispose`; CTA via `finale:cta` once.

- [x] **T8.6 — Washer split** (`5d89c05`)
  - `build-washer-model.ts` + `washer-view.ts`; `washer.ts` deleted.
  - `wash-fx` disposes the washer.

- [x] **T8.7 — Wash FX split** (`5a8024d`)
  - `wash-overlay-view.ts` + `wash-particles.ts`; slim `wash-fx.ts`.

- [x] **T8.8 — Game app composition** (`9e1fd58`)
  - `app.ts` 2-line barrel; `create-app`, `game-app`, `flow`, `input`, `viewport`, `wiring`, `debug`.

- [x] **T8.9 — Verification**
  - 14 test files / 86 tests; E2E full flow; audit 4/4; size report and known gaps documented.

- [x] **T8.10 — Stage contract conformance + tests** (`b540d49`)
  - `WashStage`/`FinaleStage` implement `Stage` (`enter`/`update(dt,now)`/`exit`).
  - `CameraDirector` behavior tests + compile-time stage-contract tests.
  - 16 test files / 95 tests.

- [x] **T8.11 — Independent review** (`docs/stage-8-independent-review.md`)
  - Verdict PASS WITH NOTES; controller-completed work accepted.
  - Open should-fix: inject `EventBus` into Wash/Finale/StrokeInput for fake-bus tests.

- [x] **T8.12 — Bus injection** (`6d1b042`)
  - `WashStage`, `FinaleStage`, end-card and `StrokeInput` accept `bus?: EventBus` (default `gameBus`);
    `game-app.ts` passes its bus. No direct `gameBus.emit` remains in stages/input.

## Process exemption

On 2026-12-02 the user granted a **retroactive exemption** from the Seaglass-per-item rule for
T8.6, T8.7, T8.8, T8.9 and the T8.11 review. T8.6/T8.7 subagents hit free-limit and the controller
finished them; T8.8/T8.9 and the review were controller-implemented. T8.10 was already approved.
The exemption is process-only; the review verdict, checks and size evidence stand.

## Final state

- `src/app.ts`: 2 lines, no gameplay.
- All shaders in `.glsl`; no shader strings in TS.
- Stages/views separated; discrete events on the typed bus; per-frame updates direct.
- `WashStage`, `TuneStage`, `FinaleStage` implement the `Stage` contract; stages/input accept an
  injected bus.
- Audio module untouched (Foley deferred).
- Size: JS 787.28 kB / gzip 211.59 kB; Meta 1,784,035 B (≤1.8 MiB target).
- Over the internal +5 KB guard; nothing trimmed to compensate.
- T7.4 manual QA still open; `CTA_URL`, MRAID builds and device runs remain external.
