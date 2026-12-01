# Stage 2 — Promote `dirt` + architecture

Active stage: **2 of 7**  
Plan: `plan.md`  
Baseline: `7c56415` / tag `baseline`  
Previous: Stage 1 complete (`70da8fc`)  
Rule: **one checklist item = one commit**.

## Context

The canonical playable is currently `dirt/index.html` → `dirt/demo.js`. The root `index.html` still boots
the old prototype through `core/three/runtime.js`. Stage 2 promotes `dirt` into `src/` with the target
architecture, switches the root entry to it, and archives `core/` + the old prototype.

Every item must leave the repository type-checkable and buildable. `dirt/` stays as a reference until
the new app renders, then it is removed in T2.7. Visual behavior must stay equivalent: idle camera,
wash gesture, 50% turn, tune stages, launch, CTA; only structure and types change.

## Checklist

- [x] **T2.1 — Add TypeScript/Vitest/ESLint/Prettier tooling**
  - Install dev deps: `typescript`, `vitest`, `@types/node`, `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`.
  - Add `tsconfig.json` (`strict`, `noEmit`, `allowJs: true` during migration, `checkJs: false`).
  - Add `vitest.config.ts` (node environment, `tests/unit/**/*.test.ts`).
  - Add `eslint.config.js` scoped to `src/**/*.ts`, `tests/**/*.ts`, `scripts/**/*.mjs` (do not lint legacy JS yet).
  - Add `.prettierrc.json`, `.prettierignore` (ignore `core/`, `dirt/`, `art/`, `public/`, `dist/`, `.versions/`).
  - Add `src/types.ts` with `Stage`, `AdPort`, `AdNetworkId`, `AppContext` contracts.
  - Scripts: `typecheck`, `test`, `lint`, `format`, `check`.
  - Acceptance: `npm run typecheck`, `npm run test`, `npm run lint` pass; `npm run build` still builds the root prototype.
  - Commit: `build: add typescript and quality tooling`

- [ ] **T2.2 — Add app shell: config, content, renderer, loop, camera, assets, error boundary**
  - `src/config.ts`: timings, camera poses, quality steps, budgets, CTA placeholder.
  - `src/content.ts`: RU strings from `text/ru.json`; typed keys.
  - `src/core/renderer.ts`: WebGLRenderer, DPR cap, resize, context-loss fallback.
  - `src/core/loop.ts`: one rAF, delta clamp, pause/resume, visibility.
  - `src/core/camera-rig.ts`: orbit poses, look targets, tweening, reduced motion.
  - `src/core/assets.ts`: GLB load from embedded script or relative URL; cache; dispose.
  - `src/core/events.ts`: debug-only local events (no network).
  - `src/main.ts` + `src/app.ts`: minimal bootstrap that renders an empty scene and calls `dispose`.
  - Acceptance: `npm run typecheck`; temporary `index.html` still boots old app; no regression.
  - Commit: `feat(core): add app shell and renderer foundation`

- [ ] **T2.3 — Migrate primitives, car, garage entities to `src/entities/`**
  - `src/entities/primitives.ts` from `src/car.js` (`box`, `mesh`, `material`, `group`, `loft`, `panel` helpers only).
  - `src/entities/car.ts` from `dirt/hero.js`: GLB nodes, wheel pivots, damage restore, `install`, `onMount`, `roll`.
  - `src/entities/garage.ts` from `dirt/garage.js`: merged static geometry, gate, shadow, open.
  - Update `dirt/hero.js` and `dirt/garage.js` imports to the new TS modules so the reference app still runs.
  - Acceptance: `npm run typecheck`; `npm run build` still passes; `dirt` dev page imports resolve.
  - Commit: `refactor(entities): move car garage and primitives to src`

- [ ] **T2.4 — Migrate wash system to `src/stages/wash/`**
  - `atlas.ts`, `surface-dirt.ts`, `view-wash.ts`, `washer.ts`, `wash-fx.ts` from `dirt/`.
  - `wash-meter.ts` as a UI component under `src/ui/`.
  - Keep algorithms and constants; add explicit types for public methods and dispose/reset.
  - Update `dirt/demo.js` imports to the new modules so the reference app still runs.
  - Acceptance: `npm run typecheck`; `npm run build`; wash modules have no `any` in public API.
  - Commit: `refactor(wash): move wash system to typed modules`

- [ ] **T2.5 — Migrate tune, finale, audio, and UI**
  - `src/stages/tune/`, `src/stages/finale/`, `src/audio/`, `src/ui/hud.ts`, `src/ui/part-art.ts`.
  - Replace DOM-id lookups with injected UI root/refs.
  - Move CSS from `dirt/*.css` into `src/ui/styles.css` (tokens + components).
  - No Russian strings outside `content.ts` / `text/ru.json`.
  - Acceptance: `npm run typecheck`; all UI strings come from content; `dirt` reference still runs.
  - Commit: `refactor(ui): move tune finale audio and hud`

- [ ] **T2.6 — Wire FSM + app; switch root entry to the new playable**
  - `src/stages/types.ts`, FSM reducer, guards, event names.
  - `src/app.ts` composition: renderer, camera, car, garage, wash, tune, finale, audio, UI.
  - New root `index.html` from `dirt/index.html`: `ad.orientation`, loader, `#ui`, `main`, inline SVG jet, module entry `/src/main.ts`.
  - `vite.config.js`: remove `three/webgpu` alias and `core` plugin imports; keep relative base; add `server`/`build` settings.
  - Keep preview adapter only; production adapters in Stage 3.
  - Acceptance: `npm run dev` renders the playable; `npm run build` succeeds; manual smoke: idle → tap → wash → 50% → turn → back → tune ×3 → launch → CTA placeholder.
  - Commit: `feat(app): wire playable fsm and switch root entry`

- [ ] **T2.7 — Archive old runtime/prototype; remove `dirt` shell**
  - `git mv core legacy/core`; `git mv src/game.js legacy/prototype/game.js`; `git mv src/hud.css legacy/prototype/hud.css`.
  - Remove `dirt/` after verifying all imports moved; remove `dirt/vite.config.js`, `dirt/build-standalone.mjs`, `dirt/index.html`, `dirt/*.js`, `dirt/*.css`, `dirt/README.md` (keep a short note in `docs/`).
  - Remove `@dimforge/rapier3d-compat` (only `legacy/core/physics.js` uses it; document that legacy is not built).
  - Remove `core`/`dirt` from Vite config and `package.json` scripts; one entry only.
  - Acceptance: `npm run build` uses only `src/`; no imports from `dirt/` or `core/`; `grep` clean.
  - Commit: `refactor: archive meshy runtime and old prototype`

- [ ] **T2.8 — Stage 2 verification record**
  - `docs/stage-2-verification.md`: file tree, `npm run check`, build output, manual smoke checklist, known gaps (adapters in Stage 3, asset optimization in Stage 4).
  - Archive `task.md` to `tasks/phase-2.md`.
  - Commit: `docs: record stage 2 promotion and architecture`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
# manual smoke: npm run dev, open the page, play through
```

## Notes / risks

- Keep `dirt/` runnable until T2.6/T2.7. Do not delete it early.
- Do not change visual constants during migration unless a type requires a small adapter.
- `core/` may still be imported by the old root entry until T2.6; archive only after the new entry works.
- If a module cannot be typed without changing behavior, stop and record the exact blocker in `task.md`.
