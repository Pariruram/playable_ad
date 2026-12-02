# Stage 8 / T8.3 — StrokeInput + WashStage

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.2 (`416a5df`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`app.ts` still owns pointer listeners, raycast/queue, `side/baseline/display/lastScore/needsRead/edited/lastRead`,
`readScore`, `dirt.dab`, `wash.measure`, `meter`, `fx` and 330 ms readback. Move that to
`StrokeInput` + `WashStage`; keep `app.ts` as flow/composition. Camera is now `CameraDirector`
(T8.2); event bus is `gameBus` (T8.0).

## Checklist

- [ ] **T8.3 — Extract stroke input and wash stage**
  - Create `src/input/stroke-input.ts`:
    - canvas `pointerdown`, window `pointermove/up/cancel/blur`;
    - left button, active pointer, `setPointerCapture` try/catch, coalesced events, 7 px subdivision,
      64 cap, mouse `buttons&1` release, final `pointerup` point before end, no final on cancel;
    - outputs **screen** points; no game state, no `flow`, no `canWash`;
    - `dispose()` removes exactly its listeners; `active`/`lastScreen`.
  - Create `src/stages/wash/wash-stage.ts` + factory:
    - owns `dirt` (surface-dirt), `view` (view-wash), `fx` (wash-fx), `meter` (wash-meter),
      queue/`prevHit`/`impact`, `side`, `baseline`, `display`, `lastScore`,
      `needsRead`, `edited`, `lastRead`, `RADIUS`, `HARDNESS`;
    - methods: `beginIntro`, `introDone(firstScreen|null, pointerHeld)`, `turnStarted(now)`,
      `turnEnded(now)`, `strokeStart`, `strokeMove`, `strokeEnd`, `invalidateRead`,
      `readScore`, `paintView`, `update(dt,now,isWashing)`, `render(renderer)`, `reset`, `dispose`;
    - preserves: 330 ms cadence, `needsRead` bypass, `ENOUGH 0.9`, `mapWashProgress`,
      `wash.sweep` before half, `dirt.finish` before done, `meter.set`, `fx.frame`,
      `fx.celebration`, intro first-tap staging, turn baseline.
    - emits `wash:progress`, `wash:half`, `wash:done` on `gameBus`; no per-frame bus events.
  - `app.ts`:
    - replace pointer listeners with `StrokeInput`;
    - remove wash math/state/dirt/fx/meter construction and disposal;
    - keep FSM timers (`introAt`, `turnAt`, `cleanAt`), flow dispatch, HUD turn/tracker, `audio.hose`,
      `hero.restore`, `tune`/`finale` wiring, lifecycle/quality/debug;
    - subscribe to `wash:half`/`wash:done` for `flow.dispatch`, HUD, `cleanAt`,
      `wash:done` audio cue; subscribe `audio:cue` → `audio.snd`;
    - emit `input:stroke`/`input:tap` on `gameBus` from `StrokeInput`; stage consumes strokes.
  - Do not touch `src/audio/`; only cue calls via app listener.
  - Delete now-unused wash code from app; no duplicate listeners/state.
  - Acceptance: typecheck/test/lint/build/E2E; full flow identical; `rg "dirt\\.dab|wash\\.measure|side|baseline|lastScore|needsRead|edited|queue|rayHit|readScore" src/app.ts` only routing/__ad; size ≤5 KB.
  - Commit: `refactor(wash): extract wash stage and input`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- Input remains screen-space; `WashStage` owns raycast/local conversion and `impact` for FX.
- Preserve pointerup final point and intro-first-tap behavior exactly.
- `fx`/`meter` remain inside WashStage for now; T8.7 splits wash-fx.
- No per-frame events on the bus; `update` is direct.
- Stop if wash progress/turn/CTA behavior or visuals change.
