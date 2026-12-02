# Stage 8 / T8.9 — Stage 8 verification

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.8 (`9e1fd58`)  
Subagent model: **`opencode/seaglass-alpha-free`** (free limit reached; controller implemented)  
Rule: **one task item = one commit**.

## Checklist

- [x] **T8.9 — Verify and document Stage 8**
  - Unit tests:
    - event bus (T8.0) on/once/emit/clear/snapshot/dedupe/throwing listeners;
    - new `tests/unit/flow-controller.test.ts`: `flow:change`, intro timing/reduced, turn
      timing/reduced, shine progress + 1830 ms handoff, `isWashing`, dispose.
  - `npm run check:all`: typecheck, 14 files / 86 tests, lint, `build:all`, `audit:ad` 4/4.
  - `npm run test:e2e`: production Meta full flow, no network/storage/errors, CTA once.
  - Size report vs Stage 7 baseline:
    - JS 776.01 → 787.10 kB (gzip 207.28 → 211.47 kB);
    - Meta 1,772,764 → 1,783,874 B (≤1.8 MiB);
    - guard exceeded; **no code/feature/visual trimmed**.
  - `docs/stage-8-verification.md`: tree, event bus, shader contract, behavior-preservation
    evidence, commands, size table, known gaps.
  - `tasks/phase-8.md`: item/commit archive.
  - README architecture + artifact sizes updated.
  - `app.ts` 2 lines; `rg` shows wash domain only in stages/routing.
  - Commit: `docs: record stage 8 architecture`

## Verification commands

```bash
npm run check:all
npm run test:e2e
npm run format:check
```

## Results

- `typecheck` PASS, `test` PASS (14 files / 86 tests), `lint` PASS.
- `build` PASS: dist JS 787.10 kB / gzip 211.47 kB.
- `build:all` PASS: Meta 1,783,874 B; Google ZIP 940,114 B; TikTok ZIP 940,233 B.
- `audit:ad` PASS 4/4.
- `test:e2e` PASS 1 test (~2.1 min).
- `format:check` PASS.

## Known gaps (unchanged)

- T7.4 manual device/network QA open; no `CTA_URL`; MRAID builds skipped.
- Audio/Foley postponed; Meta asset optimization deferred.
- No replay; RU-only; headless SwiftShader E2E.
