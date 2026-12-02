# Stage 7 — Final QA

Active stage: **7 of 7**  
Plan: `plan.md`  
Previous: Stage 6 complete (`9e61e05`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one checklist item = one commit**.

## Context

Automated gates are green. Final QA splits into:

- **automated** evidence we can produce here;
- **manual** evidence that requires real ad-network accounts, devices and a real `CTA_URL`.

The stale `dist/ad/unity` artifact was removed; `build:all` now produces Meta/Google/TikTok/preview
and skips MRAID because `CTA_URL` is TBD. Audit is 4/4.

## Checklist

- [ ] **T7.1 — Automated final gate**
  - Clean `dist/ad`; run `build:all`, `audit:ad`, `format:check`, `check:all`, `test:e2e`.
  - Record final artifact sizes, audit summary, test counts and E2E result.
  - Acceptance: all commands exit 0; no stale network artifacts.
  - Commit: `docs: record final automated qa`

- [ ] **T7.2 — Manual QA checklist authored**
  - `docs/qa-checklist.md`: devices (iPhone SE/11/14, Pixel 4a/6a, Samsung mid, low-end Android),
    in-app WebViews (Facebook/Instagram/TikTok/Google), network preview tools (Google Ad Preview,
    Meta Playable Preview, TikTok Ads Manager, Unity Ad Testing, AppLovin Playable Preview), and
    scenarios: cold load, first tap, wash front/back, turn, each tuning choice, launch, CTA, mute,
    background/foreground, rotate, rapid strokes, WebGL context loss, blocked SDK.
  - Include expected result per check and a “pass/fail/evidence” column.
  - Acceptance: checklist is actionable without reading chat history.
  - Commit: `docs: add manual playable qa checklist`

- [ ] **T7.3 — Final report + archive**
  - `docs/stage-7-final-qa.md`: automated results, artifact sizes, audit, E2E, known manual items
    blocked on `CTA_URL`/network accounts/devices.
  - Update `plan.md` change log: Stage 7 automated complete; manual sign-off pending.
  - Archive `task.md` to `tasks/phase-7.md`, leaving the manual sign-off item unchecked.
  - Commit: `docs: record stage 7 final qa`

- [ ] **T7.4 — Manual sign-off (blocked on user)**
  - Provide a real `CTA_URL`, build Unity/AppLovin, run network preview tools and physical-device QA.
  - Record evidence in `docs/qa-checklist.md`; then mark this item complete.
  - **Cannot be done by the agent without network accounts/devices.**

## Verification commands

```bash
npm run build:all
npm run audit:ad
npm run format:check
npm run check:all
npm run test:e2e
```

## Notes

- `CTA_URL` is intentionally TBD; MRAID builds fail/skip until it is provided.
- Do not mark T7.4 complete without real evidence.
- Build outputs are gitignored; only docs/task changes are committed.
