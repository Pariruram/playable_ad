# Stage 8 / T8.4 — TuneStage + TunePanelView + parts

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.3 (`28d4754`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`src/stages/tune/tune-panel.ts` (166 lines) mixes DOM view, keyboard input, stage state machine,
drop animation, install callback and audio/camera callbacks. `app.ts` wires `onStage` (camera),
`onMount` (hero + audio), `onChoose` (audio) and `onFinished` (flow + finale). Split into
`tune-stage.ts` (controller), `tune-panel-view.ts` (DOM/keyboard) and `parts.ts` (data), and route
discrete events through `gameBus`.

## Checklist

- [x] **T8.4 — Extract tune stage and view**
  - Create `src/stages/tune/parts.ts`:
    - `CHOICES` (kit/wheels/wing + `ContentKey` labels) moved verbatim.
    - `TUNE_STAGE_COUNT = 3`, `VARIANT_COUNT = 3`, `LIFT = 1.55`,
      `DROP_MS = TIMING.tuneDrop` (690; remove hardcoded `690`),
      spring constants (`0.77`, `2.3`, `-0.1`, `0.23`), `FLASH_MS = 390`,
      keyboard helper for `Digit1..Digit3`.
    - Re-export `partArt` from `src/ui/part-art.ts`; do not move hero model code.
  - Create `src/stages/tune/tune-panel-view.ts`:
    - DOM construction (`.ad-tune`, `.ad-tune-counter`, `.ad-tune-title`,
      `.ad-tune-choices`, `.ad-tune-flash`), `partArt`, `t()`, buttons,
      `data-variant`, `chosen`, `disabled`, `hidden`.
    - `window keydown` for `Digit1..Digit3` with `!event.repeat`; remove on dispose.
    - API: `mount(host)`, `setVisible`, `render(stage, { chosen, disabled })`,
      `setDisabled`, `flash`, `counter`, `dispose`.
    - Keep `tune-panel.css` import and exact class names (E2E contract).
  - Create `src/stages/tune/tune-stage.ts`:
    - `createTuneStage(host, { install, bus? })` with `Stage`-style `enter`,
      `update(dt, now)`, `exit`, `reset`, `dispose`, plus `pick(variant)` and `stage` getter.
    - Owns `stage` 0..3, `animation { part, original, start, lift }`, `enabled`, `done`.
    - Preserve guards: `enter` no-op if `enabled||done`; `pick` no-op unless
      `enabled && !done && !animation && variant 0..2`; `install` null aborts.
    - Preserve 690 ms drop, spring curve, `progress === 1` exact reset, 390 ms flash.
    - One pick per stage; `stage++`; `tune:done` instead of `tune:stage(3)`.
    - Emit `tune:stage { stage }`, `tune:pick { stage, variant }`,
      `tune:mount { stage }`, `tune:done {}` and `audio:cue`
      (`ui_click` 0.44; `drop_place` 0.62, rate `0.95 + stage * 0.038`).
    - No DOM, no camera, no hero, no flow, no direct `audio.*`.
  - Rewire `app.ts`:
    - `createTunePanel` → `createTuneStage`; `tune.start()` → `enter()`;
      `tune.update(time)` → `update(dt, time)`; `tune.stage` for `__ad`.
    - Listen `tune:stage` → `director.play(\`tune${stage}\` as CameraPose, { reducedMotion })`.
    - Listen `tune:mount` → `hero.onMount(stage)` + `audio.hose(false)`.
    - Listen `tune:done` → `flow.dispatch("tuneDone")` → `director.stop()` →
      `finale.start(performance.now(), director.look)` — exact order.
    - Remove direct tune `audio.snd`; reuse the T8.3 `audio:cue` router.
    - Delete `tune-panel.ts`; no shim, no duplicate panel.
  - Do not touch `src/audio/`, `src/entities/car.ts`, camera, finale, ad, FSM, shaders.
  - Acceptance: typecheck/test/lint/build/E2E; tune 690 ms and 720 ms camera unchanged;
    CTA once; `rg "createTunePanel|tune-panel"` clean; `rg "audio\\.snd|hero\\.|director\\.|flow\\." src/stages/tune` only none.
  - Size: report exact JS/Meta delta. **Never remove working code or features to fit a size
    number.** If it grows past the guard, stop and report the delta and cause.
  - Commit: `refactor(tune): extract tune stage and view`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `TIMING.tuneDrop = 690`, `TIMING.tuneStage = 720`; they run concurrently — keep both.
- Reduced motion affects camera only; do not gate the drop spring or flash.
- `hero.install` returns `Group | null`; `hero.onMount` only matters for wheels (stage 1).
- Keyboard digits coexist with the app's idle `Space/Enter` listener; do not add `preventDefault`.
- `part` stays parented to the hero; on dispose restore `part.position.y`, do not remove hero parts.
- E2E waits ~900 ms per tune stage; no selector/class changes.
- Do not add per-frame bus events.
