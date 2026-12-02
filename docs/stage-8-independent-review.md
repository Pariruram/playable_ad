# Stage 8 — Independent review

Status: **completed** (controller-performed at explicit user direction; Seaglass free-limit unavailable)  
Scope: T8.6, T8.7, T8.8, T8.9, T8.10, T8.12 and the process record.  
Verdict: **PASS WITH NOTES** — no blocker; controller-completed work is acceptable to keep.

## Verdicts

| Item | Verdict | Evidence |
|---|---|---|
| T8.6 washer split | **PASS** | `git show 5d89c05`; `build-washer-model.ts` pure construction; `washer-view.ts` preserves `place`/`drip`/`hide`/`render`; `wash-fx.dispose` now disposes washer |
| T8.7 wash-fx split | **PASS** | `git show 5a8024d`; exact SVG paths/attrs, 84-pool, `renderOrder=4`, RNG order, `dt` clamp, `emit/shown`, public `WashFx` |
| T8.8 GameApp | **PASS WITH NOTES** | `app.ts` 2 lines; frame order/dispose/timings match the pre-split app; `game-app.ts` is 267 lines vs plan target `<150` |
| T8.9 verification docs | **PASS** | current tree: 16 files / 95 tests, E2E 1 passed, audit 4/4, sizes match `docs/stage-8-verification.md` |
| T8.10 Stage conformance | **PASS** | `WashStage`/`FinaleStage extends Stage`; app uses `wash.update(dt,time)` / `finale.update(dt,time)`; `npm run check` green |
| T8.11 review | **PASS WITH NOTES** | this report |
| T8.12 bus injection | **PASS** | `bus?: EventBus` added to Wash/Finale/StrokeInput/end-card; app passes its bus; no direct `gameBus.emit` in stages/input |

## Findings

### 1. resolved — stages hardcoded the singleton bus

Originally `WashStage`, `FinaleStage`, `end-card-view` and `StrokeInput` imported `gameBus` directly,
so only `TuneStage` was fake-bus testable. Fixed in `6d1b042`:

- `WashStageOptions`, `FinaleStageOptions`, `StrokeInputOptions` accept `bus?: EventBus`
  (default `gameBus`);
- `createEndCardView(host, bus)` accepts the bus;
- `game-app.ts` passes its `bus` to wash, finale, tune and input.

`Select-String` now finds **no** `gameBus.emit` in `src/stages` or `src/input`; only the default
fallback/import remains.

### 2. note — `game-app.ts` exceeds the target line count

`src/app/game-app.ts` is **267 lines**; the plan target tree says `<150`. The hard DoD
(`src/app.ts` <150 / no gameplay) is met: `src/app.ts` is 2 lines and contains no logic. The excess is
stage construction, event wiring and the frame body, all behavior-preserving.

### 3. note — stage-contract tests are compile-time only

`tests/unit/stage-contract.test.ts` proves assignability of `WashStage`/`FinaleStage` to `Stage`, but
does not instantiate them (WebGL/DOM dependencies). This is intentional and caught by `tsc`; it is not
a runtime integration test.

### 4. process note — controller-completed items (exempted)

- T8.6/T8.7 were finished by the controller after Seaglass free-limit errors.
- T8.8/T8.9 were controller-implemented; T8.8 `task.md` was written after implementation.
- T8.10 and this review were explicitly approved by the user for controller execution.
- On 2026-12-02 the user granted a **retroactive exemption** for T8.6, T8.7, T8.8, T8.9 and this
  review from the Seaglass-per-item rule. The exemption is process-only and does not alter the
  review verdict, checks or size evidence.

No code was trimmed to compensate for size. The controller work reviewed here matches the plan and
the earlier audits; keeping it is acceptable.

## Verification evidence

```text
npm run check:all
  typecheck            PASS
  test                 PASS  16 files / 95 tests
  lint                 PASS
  build:all            PASS  meta 1,784,035 B; google zip 940,208 B; tiktok zip 940,329 B
  audit:ad             PASS  4/4 networks

npm run build          PASS  JS 787.28 kB / gzip 211.59 kB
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

Keep T8.6–T8.12. The bus-injection finding is resolved; the remaining `game-app.ts` line-count target
is a soft note, not a DoD blocker. External T7.4/CTA/MRAID/audio/Meta items remain as listed.
