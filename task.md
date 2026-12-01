# Stage 1 — Dead stack cleanup

Active stage: **1 of 7**  
Plan: `plan.md`  
Baseline: `7c56415` / tag `baseline`  
Rule: **one checklist item = one commit** (commit after the item is verified).

## Context

The repo contains two playable implementations. The canonical one is `dirt/` (GLB coupe, wash, tune, finale).
The root `src/game.js` prototype and the Meshy `core/` runtime are not part of the target ad path.
Stage 1 removes only the dead stack that is safe to remove now. Promotion of `dirt/` and archival of
`core/` happen in Stage 2, so the app stays runnable after every commit.

`CTA_URL` is intentionally unknown for now. It will be a build-time env value in Stage 5;
MRAID release builds must fail when it is missing.

## Checklist

- [x] **T1.1 — Remove Phaser runtime and dependency**
  - Remove `phaser` from `package.json` and `package-lock.json` (`npm uninstall phaser`).
  - Delete `core/phaser/runtime.js` and `core/phaser/data-images.js` (and the `core/phaser/` folder).
  - Remove the Phaser comment from `index.html` (line ~79) and any dead references.
  - Keep `core/picture.js` for now; only remove the unused `hidePhaserHud` helper if it becomes unused.
  - Acceptance: `grep -ri phaser --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.versions` returns nothing except historical docs if intentionally kept; `npm run build` succeeds.
  - Commit: `refactor: remove phaser runtime and dependency`

- [x] **T1.2 — Remove unused multiplayer dependencies**
  - `npm uninstall @colyseus/sdk @colyseus/core @colyseus/ws-transport`.
  - Do not remove `@dimforge/rapier3d-compat` yet: `core/physics.js` still imports it and `core/` is archived in Stage 2.
  - Acceptance: no `colyseus` imports outside `node_modules`; `npm run build` succeeds.
  - Commit: `chore: drop unused colyseus dependencies`

- [ ] **T1.3 — Move source-only model files out of `public/`**
  - Create `art/source/`.
  - `git mv public/models/coupe.glb art/source/coupe.glb`.
  - `git mv public/models/coupe.quad.json art/source/coupe.quad.json`.
  - Update `dirt/prepare-coupe.py` to read `art/source/coupe.glb` and write
    `public/models/coupe-game.glb` relative to the project root.
  - Update `dirt/README.md` if it mentions the old source path.
  - Keep `public/models/coupe-game.glb` as the runtime model.
  - Acceptance: `public/models/` contains only the runtime GLB; `prepare-coupe.py` paths resolve from
    the project root; `npm run build` succeeds; no runtime code references `public/models/coupe.glb`.
  - Commit: `chore(assets): move source model out of public`

- [ ] **T1.4 — Add Stage 1 verification record**
  - Write `docs/stage-1-verification.md` with:
    - `npm ls --depth=0` output (no Phaser / Colyseus),
    - `grep` result for Phaser,
    - `npm run build` result and output size,
    - list of files moved/deleted.
  - Acceptance: record matches the actual commands run.
  - Commit: `docs: record stage 1 cleanup verification`

## Verification commands

```bash
npm ls --depth=0
grep -ri phaser --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.versions .
grep -ri colyseus --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.versions .
npm run build
du -sh dist
```

## Notes / risks

- The root prototype still uses `core/three/runtime.js`; do not delete `src/game.js` or `core/` here.
- `core/physics.js` keeps the Rapier import until Stage 2 archives `core/`.
- If `npm uninstall` needs the network and fails, stop and report the exact error.
- Do not touch `public/models/coupe-game.glb`; it is the runtime asset.
