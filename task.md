# Stage 8 / T8.10 — Stage contract conformance + camera/stage tests

Active stage: **8 of 8 (follow-up)**  
Plan: `plan.md` §3.7, Definition of Done  
Previous: T8.9 (`377455e`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

The architecture split is complete, but the plan DoD is not fully met:

- `WashStage` and `FinaleStage` do **not** implement `src/types.ts` `Stage`.
- There are no unit tests for `CameraDirector` or the stage contract.

This item closes those two gaps without changing gameplay, visuals, timings or the event bus.

## Checklist

- [x] **T8.10 — Stage conformance + missing tests**
  - `WashStage` (`src/stages/wash/wash-stage.ts`):
    - import `Stage`; `interface WashStage extends Stage`.
    - add `enter(): void` (same effect as `beginIntro`; keep `beginIntro` for the app).
    - add `exit(): void` (clear intro/stroke/queue/impact/`needsRead`/`edited`; do **not** reset
      `side`/`baseline`/`display`/`lastScore` — that stays `reset()`).
    - change `update(dt, now, isWashing?)` so the third arg is optional and defaults to the
      existing `isWashing` port; keep the exact dab/readback/fx order.
    - `reset`/`dispose` already exist; no behavior change.
  - `FinaleStage` (`src/stages/finale/finale-stage.ts`):
    - import `Stage`; `interface FinaleStage extends Stage`.
    - add `enter(): void` → `start(performance.now())`; keep `start(time, look?)`.
    - change `update(now)` → `update(_dt: number, now: number)`; update the single caller
      `src/app/game-app.ts` to `finale.update(dt, time)`.
    - `exit`/`reset`/`dispose` already exist; keep the exact end/CTA/restore behavior.
  - `src/app/game-app.ts`: `wash.update(dt, time)` (2-arg Stage call) and
    `finale.update(dt, time)`.
  - Add `tests/unit/camera-director.test.ts` (node env, no DOM):
    - constructor camera/fov/look;
    - reduced-motion pose applies instantly and finite;
    - animated `play("intro")` changes the camera after updates;
    - `stop()` freezes the camera (update is a no-op);
    - `setViewport` updates `aspect` and does not jump the stopped pose;
    - idle orbit moves after time advances;
    - `dispose()` is safe/idempotent.
  - Add `tests/unit/stage-contract.test.ts`:
    - compile-time assignability of `WashStage` and `FinaleStage` to `Stage` (a typed helper
      invoked with the stage types; no GPU/DOM instantiation);
    - runtime assertion that the helper accepts the typed value (trivial, documents intent).
  - Do not touch gameplay values, shaders, audio, ad networks, flow transitions, CSS, assets,
    package deps. Do not trim features for size.
  - Acceptance: typecheck/test/lint/build/E2E green; `WashStage`/`FinaleStage` extend `Stage`;
    no behavior or visual change; size delta reported.
  - Commit: `refactor(stages): conform to Stage contract`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `Stage.update(dt, now)` has two args; making the wash third arg optional is the minimal
  structural change (integer/boolean types would otherwise fail assignability).
- `FinaleStage.update` changes from `(now)` to `(dt, now)`; only `game-app.ts` calls it.
- `enter()` for finale is an adapter for the contract; the app still uses `start(time, look)`
  because it passes `performance.now()` and `director.look`.
- Tests must not instantiate WebGL or DOM-dependent stages; keep them type-level for conformance.
- No per-frame event bus changes.
