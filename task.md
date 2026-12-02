# Stage 8 / T8.12 — Inject the event bus into stages/input

Active stage: **8 of 8 (complete)**  
Plan: `plan.md` §3.7 Definition of Done  
Previous: T8.11 (`eb83518`)  
Subagent model: **`opencode/seaglass-alpha-free`** (free-limit unavailable; user approved controller execution)  
Rule: **one task item = one commit**.  
Status: **Stage 8 complete** — T8.12 is the final item; process exemption recorded in plan §3.7.

## Context

T8.11 found one should-fix: `TuneStage` accepts an injected `EventBus`, but `WashStage`,
`FinaleStage`, `end-card-view` and `StrokeInput` import the singleton `gameBus` directly. The plan DoD
requires stages to be “testable with fake bus/ports”. This item injects the bus with the singleton as
the default, preserving all behavior.

## Checklist

- [x] **T8.12 — Inject event bus**
  - `src/stages/wash/wash-stage.ts`:
    - add `bus?: EventBus` to `WashStageOptions`;
    - `const bus = options.bus ?? gameBus`;
    - replace the three `gameBus.emit` calls (`wash:progress`, `wash:half`, `wash:done`).
  - `src/stages/finale/finale-stage.ts`:
    - add `bus?: EventBus` to `FinaleStageOptions`;
    - use it for `audio:cue` (screech/jingle);
    - pass it to `createEndCardView(host, bus)`.
  - `src/stages/finale/end-card-view.ts`:
    - `createEndCardView(host, bus = gameBus)`; emit `finale:cta` on the injected bus.
  - `src/input/stroke-input.ts`:
    - add `bus?: EventBus` to `StrokeInputOptions`;
    - use it for `input:stroke` / `input:tap`, default `gameBus`.
  - `src/app/game-app.ts`:
    - pass the app `bus` to `createWashStage`, `createFinaleStage`, `createTuneStage` and
      `createInputRouter`.
  - Do not change event names, payloads, ordering, timings, gameplay, visuals, CSS, shaders,
    audio module, ad networks or package deps.
  - Acceptance: typecheck/test/lint/build/E2E green; no behavior change; size delta reported;
    `rg "gameBus" src/stages src/input` shows only the default fallback/import, not direct emits.
  - Commit: `refactor(stages): inject event bus`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `bus` stays optional with `gameBus` default, so existing callers and tests keep working.
- No per-frame events; only discrete events move to the injected bus.
- The T8.11 review report should be updated after this item to mark finding 1 resolved.
