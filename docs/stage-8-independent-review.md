# Stage 8 — Independent review

Status: **completed** (controller-performed at explicit user direction; Seaglass free-limit unavailable)  
Scope: T8.6, T8.7, T8.8, T8.9, T8.10 and the process record.  
Verdict: **PASS WITH NOTES** — no blocker; controller-completed work is acceptable to keep.

## Verdicts

| Item | Verdict | Evidence |
|---|---|---|
| T8.6 washer split | **PASS** | `git show 5d89c05`; `build-washer-model.ts` pure construction; `washer-view.ts` preserves `place`/`drip`/`hide`/`render`; `wash-fx.dispose` now disposes washer |
| T8.7 wash-fx split | **PASS** | `git show 5a8024d`; exact SVG paths/attrs, 84-pool, `renderOrder=4`, RNG order, `dt` clamp, `emit/shown`, public `WashFx` |
| T8.8 GameApp | **PASS WITH NOTES** | `app.ts` 2 lines; frame order/dispose/timings match the pre-split app; `game-app.ts` is 267 lines vs plan target `<150` |
| T8.9 verification docs | **PASS** | current tree: 16 files / 95 tests, E2E 1 passed, audit 4/4, sizes match `docs/stage-8-verification.md` |
| T8.10 Stage conformance | **PASS** | `WashStage`/`FinaleStage extends Stage`; app uses `wash.update(dt,time)` / `finale.update(dt,time)`; `npm run check` green |

## Findings

### 1. should-fix — stages still hardcode the singleton bus

`TuneStage` accepts an injected bus, but the other stages/input do not:

- `src/stages/wash/wash-stage.ts:3` imports `gameBus`; emits at `:124`, `:178`, `:183`;
  `WashStageOptions` (`:28-50`) has no `bus`.
- `src/stages/finale/finale-stage.ts:3` imports `gameBus`; emits at `:244`, `:254`;
  `FinaleStageOptions` (`:77-89`) has no `bus`.
- `src/stages/finale/end-card-view.ts:1,39` emits `finale:cta` on `gameBus` with no injection.
- `src/input/stroke-input.ts:2,58,138` emits `input:*` on `gameBus` with no injection.

The plan DoD says stages should be “testable with fake bus/ports”. `TuneStage` is; the others are
not. This is a real testability gap, not a behavior bug. Recommended follow-up: add optional
`bus?: EventBus` to those options, default to `gameBus`, pass the app bus from `game-app.ts`, and add
a small fake-bus test where practical.

### 2. note — `game-app.ts` exceeds the target line count

`src/app/game-app.ts` is **267 lines**; the plan target tree says `<150`. The hard DoD
(`src/app.ts` <150 / no gameplay) is met: `src/app.ts` is 2 lines and contains no logic. The excess is
stage construction, event wiring and the frame body, all behavior-preserving.

### 3. note — stage-contract tests are compile-time only

`tests/unit/stage-contract.test.ts` proves assignability of `WashStage`/`FinaleStage` to `Stage`, but
does not instantiate them (WebGL/DOM dependencies). This is intentional and caught by `tsc`; it is not
a runtime integration test.

### 4. process note — controller-completed items

- T8.6/T8.7 were finished by the controller after Seaglass free-limit errors.
- T8.8/T8.9 were controller-implemented; T8.8 `task.md` was written after implementation.
- T8.10 and this review were explicitly approved by the user for controller execution.

No code was trimmed to compensate for size. The controller work reviewed here matches the plan and
the earlier audits; keeping it is acceptable.

## Verification evidence

```text
npm run check:all
  typecheck            PASS
  test                 PASS  16 files / 95 tests
  lint                 PASS
  build:all            PASS  meta 1,783,975 B; google zip 940,149 B; tiktok zip 940,268 B
  audit:ad             PASS  4/4 networks

npm run test:e2e       PASS  1 test, ~2.2 min
git status             clean
```

T8.9 documentation claims were checked against this tree; the historical `14 files / 86 tests`
entry in `tasks/phase-8.md` is accurate for T8.9, and `docs/stage-8-verification.md` now reports the
current `16 / 95` count and current sizes.

## Residual external items (not code defects)

- T7.4 manual device/network QA remains unsigned; needs real `CTA_URL`, MRAID builds, network
  preview accounts and physical devices.
- Audio/Foley and Meta asset optimization remain explicitly deferred.
- E2E runs on SwiftShader; no device FPS/first-frame measurements.
- No replay; RU-only.

## Recommendation

Keep T8.6–T8.10. Schedule the bus-injection follow-up (finding 1) before declaring the architecture
fully closed; the `game-app.ts` line-count target is a soft note.
