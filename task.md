# Stage 8 / T8.11 — Independent architecture & process review

Active stage: **8 of 8 (process close-out)**  
Plan: `plan.md` §3.7, Definition of Done  
Previous: T8.10 (`b540d49`, docs `65c9ec2`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **read-only review; one docs commit for the report**.

## Context

The Stage 8 architecture works and the automated suite is green, but the required process was not
followed end to end:

- **T8.6 / T8.7**: the Seaglass subagents hit free-usage limits; the controller finished and committed
  the splits (`5d89c05`, `5a8024d`).
- **T8.8 / T8.9**: implemented directly by the controller (`9e1fd58`, `377455e`); T8.8 `task.md` was
  written after implementation.
- **T8.10**: controller implementation was explicitly approved by the user (`b540d49`).

Before closing Stage 8, an independent Seaglass review must check that the controller-completed work
matches the plan and did not silently change behavior, visuals, resources or scope.

## Review scope

Read `plan.md` §3.7, `docs/stage-8-verification.md`, `tasks/phase-8.md`, `task.md`, and the diffs:

- `5d89c05` — washer model/view split (controller-completed)
- `5a8024d` — wash overlay/particles split (controller-completed)
- `9e1fd58` — GameApp composition root (controller-implemented)
- `377455e` — Stage 8 verification docs (controller-implemented)
- `b540d49` — Stage contract conformance (user-approved controller work)
- `65c9ec2` — review/follow-up docs

## Checklist

- [x] **T8.11 — Independent review**
  - Verify **T8.6** against the washer audit:
    - `build-washer-model.ts` is pure construction (no scene/camera/renderer/environment);
    - `washer-view.ts` preserves `place`/`drip`/`hide`/`render`/`state` math exactly;
    - merge key/order, nozzle anchor, bead pool, materials, `autoClear`/`clearDepth`;
    - `washers.dispose()` frees owned geometry/material/beads/lights, never `scene.environment`;
    - no draw-order or visual regression.
  - Verify **T8.7** against the wash-fx audit:
    - `wash-overlay-view.ts` preserves exact SVG attributes/paths/hidden/viewBox/glint constants;
    - `wash-particles.ts` preserves 84-pool, `renderOrder=4`, RNG order, gravity, sizing,
      `needsUpdate` rule, projection in CSS pixels;
    - `wash-fx.ts` preserves washer orchestration, `dt` clamp, `emit/shown`, `canWash=false` branch,
      public `WashFx` and disposal order.
  - Verify **T8.8** against the pre-split `app.ts`:
    - `src/app.ts` has no gameplay/DOM/FSM/audio logic (2-line barrel);
    - `create-app.ts` is composition only; `game-app.ts` frame order matches the old frame;
    - `flow.ts` preserves intro `470`/reduced `1`, turn `1140`/reduced `460`, shine `640`,
      `1830` handoff, `progress === 1`;
    - input `pointerdown/move/up/cancel/blur`, 7 px/64, final point, intro first tap, `endStroke`
      on half/done, idle Space/Enter, audio unlock;
    - wiring order: half/done -> endStroke/hose/dispatch/HUD/cue; tune mount -> hero mount + hose;
      tune done -> `tuneDone` -> `director.stop` -> `finale.start`;
    - viewport resize/adaptive DPR/wash invalidate; dispose order and full listener removal;
    - no per-frame bus events; no feature/visual trimming.
  - Verify **T8.9** claims:
    - test count, E2E result, size numbers and audit status match the committed tree;
    - docs do not claim manual device QA, real `CTA_URL` or MRAID passes.
  - Run, without editing source:
    - `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build`;
    - `npm run build:all` + `npm run audit:ad`;
    - `npm run test:e2e` if the environment allows (~2.1 min).
  - Write `docs/stage-8-independent-review.md`:
    - verdict per item: PASS / PASS WITH NOTES / FAIL;
    - exact file:line evidence for any finding;
    - severity (blocker / should-fix / note);
    - explicit statement whether the controller-completed work is acceptable to keep.
  - Do **not** modify source, stages, tests, assets, package files or existing docs other than the new
    review report. Do not “fix” findings in this item; report them.
  - Commit: `docs: add independent stage 8 review`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run build:all
npm run audit:ad
npm run test:e2e
```

## Notes / risks

- This is a compliance and code-quality review, not a redesign. Do not reopen closed decisions
  (audio/Foley deferred, Meta optimization deferred, no replay, RU-only).
- Size may be over the internal +5 KB guard; the rule is **no trimming**, so do not flag the overage
  as a defect by itself.
- If a blocker is found, document it and stop; the controller will schedule a separate fix item.
- Seaglass free-limit failures must be reported, not silently bypassed.
