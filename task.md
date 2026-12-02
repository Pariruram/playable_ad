# Stage 6 — Tests + docs

Active stage: **6 of 7**  
Plan: `plan.md`  
Previous: Stage 5 complete (`c7ec700`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one checklist item = one commit**.

## Context

Stage 5 artifacts: Meta 1,772,385 B; Google ZIP 935,734 B; TikTok ZIP 935,854 B;
audit 5/5; 9 unit files / 37 tests. Playwright browsers are installed locally
(`chromium-1248`, `chromium_headless_shell-1248`) but `@playwright/test` is not a dependency.

Stage 6 adds E2E coverage, fills unit gaps, adds CI and a real README. `CTA_URL` remains TBD;
MRAID builds stay skipped.

## Checklist

- [ ] **T6.1 — Unit coverage for FSM, progress and content**
  - Add Vitest tests for `src/core/fsm.ts` (guards/transitions, no illegal moves),
    `src/ad/cta.ts` already covered; progress mapping (`ENOUGH`, 50/100, baseline) as a pure helper
    if practical; `src/content.ts` keys and RU strings.
  - Keep tests deterministic and fast; no browser/WebGL.
  - Acceptance: `npm run test` green; new tests fail if a transition/guard is removed.
  - Commit: `test(core): cover fsm progress and content`

- [ ] **T6.2 — Playwright E2E for the production Meta HTML**
  - Add `@playwright/test` as a devDependency (use the installed `chromium-1248` browser; no extra
    browser download if possible).
  - Add `playwright.config.ts` (headless, `--use-gl=swiftshader`, one worker, file:// or static server)
    and `tests/e2e/playable.spec.ts`.
  - Test `dist/ad/meta/index.html`:
    - loader hidden, canvas present, no console errors;
    - zero `http(s)` requests after load (data/blob/file only);
    - no writes to localStorage (stub/setItem counter);
    - full flow via real pointer input: idle → tap → wash → turn → tune ×3 → end card CTA;
    - CTA stub `FbPlayableAd.onCTAClick` called exactly once.
  - Add `test:e2e` script; document that `npm run build:all` must run first.
  - Acceptance: test passes locally; no flake in two consecutive runs.
  - Commit: `test(e2e): cover production playable flow`

- [ ] **T6.3 — CI + aggregate checks**
  - Add `.github/workflows/ci.yml`:
    - Node 22, `npm ci`, `build:all`, `audit:ad`, `typecheck`, `test`, `lint`,
      `npx playwright install --with-deps chromium`, `test:e2e`.
  - Add `check:all` script = typecheck + test + lint + build:all + audit.
  - Add `format:check` (Prettier check) and include in CI.
  - Acceptance: workflow file is valid YAML; local `npm run check:all` passes.
  - Commit: `ci: add full playable check pipeline`

- [ ] **T6.4 — README + architecture docs**
  - Root `README.md`: what the ad is, stack (three.js WebGL), commands (`dev`, `build:ad`,
    `build:all`, `audit:ad`, `assets:optimize`, `assets:atlas`, `test`, `test:e2e`), network matrix,
    size budgets, CTA_URL policy, architecture tree, QA checklist.
  - Update `design.md` only if it contradicts the final implementation; do not rewrite art direction.
  - Add short `docs/network-matrix.md` if README gets too long.
  - Acceptance: a new developer can build/audit/test without reading chat history.
  - Commit: `docs: add production readme and network matrix`

- [ ] **T6.5 — Stage 6 verification**
  - `docs/stage-6-verification.md`: test counts, E2E result, CI/check output, README links, known gaps.
  - Archive `task.md` to `tasks/phase-6.md`; update `plan.md` change log.
  - Commit: `docs: record stage 6 test and docs pass`

## Verification commands

```bash
npm run build:all
npm run audit:ad
npm run test
npm run test:e2e
npm run typecheck
npm run lint
npm run format:check
npm run check:all
```

## Notes / risks

- Playwright must not add a second browser download if `chromium-1248` matches `@playwright/test`.
- E2E on SwiftShader is slower; use generous timeouts and one worker.
- Do not test MRAID CTA without a real `CTA_URL`; use Meta for CTA-once.
- Keep `dist/` gitignored; E2E builds it in CI/local.
- One writer per file; no two subagents editing `package.json` concurrently.
