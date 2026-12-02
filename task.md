# Stage 8 / T8.0 — Typed event bus

Active stage: **8 of 8**  
Plan: `plan.md` (section 3.7)  
Previous: Stage 7 automated QA (`5e699d1`) and UI fixes (`32797b7`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

Stage 8 starts with the event bus because `WashStage`, `TuneStage`, `FinaleStage` and `AudioDirector`
will communicate through it. Existing `src/core/events.ts` is a debug-only helper and has no
production consumers. The bus must be typed, testable, and free of per-frame events.

Stage 8 baseline (measure before/after):

```text
dist JS:   776.01 kB / 207.28 kB gzip
Meta HTML: 1,772,764 B
```

## Checklist

- [x] **T8.0 — Typed event bus**
  - Create `src/app/events.ts`.
  - `GameEventMap` with the events from `plan.md` §3.7:
    `input:tap`, `input:stroke`, `wash:progress`, `wash:half`, `wash:done`,
    `tune:stage`, `tune:pick`, `tune:mount`, `tune:done`, `finale:cta`,
    `audio:cue`, `flow:change`, `ad:pause`, `ad:resume`.
  - `createEventBus()` with typed `on`, `once`, `emit`, `clear`; `on/once` return an unsubscribe.
  - `emit` iterates a snapshot so listeners can unsubscribe during dispatch.
  - `once` removes itself before the callback (no re-entry).
  - Export a singleton `gameBus` for the app, but tests use `createEventBus()`.
  - Remove/retire the unused `src/core/events.ts` if nothing imports it; do not leave two buses.
  - Do **not** integrate the bus into `app.ts` yet (T8.8); no behavior change.
  - Add `tests/unit/events.test.ts`: on/off, once, multiple listeners, clear, payload typing,
    unsubscribe during emit, no duplicate listeners.
  - Acceptance: typecheck/test/lint/build; size delta ≤2 KB; no audio changes.
  - Commit: `feat(app): add typed event bus`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
```

## Notes / risks

- No per-frame events; only discrete game/platform events.
- Do not use `any` for payloads; `GameEventMap` is the source of truth.
- Listeners that throw should not silently disappear; document the chosen behavior.
- This task must not touch `src/audio/`, shader files, stages, or `app.ts`.
- If removing `src/core/events.ts` breaks an import, stop and report instead of editing unrelated code.
