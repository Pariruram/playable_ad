# Stage 3.5 — Three.js native pass

Active stage: **3.5 of 7**  
Plan: `plan.md`  
Previous: Stage 3 complete (`86cebbe`)  
Subagent model: **`opencode/hy4-flash-free`** (“Hy4 flash Free”)  
Rule: **one checklist item = one commit**.

## Context

Replace hand-written engine code with three.js-native APIs where they exist. Do **not** rewrite
domain code that three.js does not cover (dirt shader, UV visibility scoring, procedural art, FSM,
HUD, audio synth, ad adapters).

Order is deliberate: loop → camera → atlas. Each item must keep the playable runnable.

## Checklist

- [x] **T3.5.1 — Native render loop + Timer**
  - `src/core/loop.ts`: remove hand-written `requestAnimationFrame` and delta math.
  - Use `renderer.setAnimationLoop(...)` and `THREE.Timer` (`update(timestamp)`, `getDelta()`).
  - Pause: `setAnimationLoop(null)`; resume: `timer.reset()` + restart.
  - `src/ui/wash-meter.ts`: remove its own `requestAnimationFrame`; drive progress from the app
    tick or WAAPI. No second loop.
  - Keep `onPause`/`onResume` behavior used by `src/ad/lifecycle.ts`.
  - Acceptance: `rg "requestAnimationFrame" src` empty; `npm run typecheck && npm run test &&
    npm run lint && npm run build`; dev smoke: idle → wash → turn → tune → CTA still works.
  - Commit: `refactor(core): use renderer animation loop and timer`

- [ ] **T3.5.2 — Camera AnimationMixer + CatmullRomCurve3**
  - `src/core/camera-rig.ts`: remove the custom `Tween` class/logic.
  - Build `AnimationClip`s with `VectorKeyframeTrack(".position")` and
    `QuaternionKeyframeTrack(".quaternion")` for intro/turn/tune/launch poses.
  - `AnimationMixer(camera)` with `LoopOnce`, `clampWhenFinished`, `crossFade`.
  - Idle orbit uses `CatmullRomCurve3` + `getPointAt`; `camera.lookAt(target)`.
  - `prefers-reduced-motion` applies poses instantly.
  - `finale` keeps direct camera control; stop/pause mixer on launch.
  - Acceptance: no custom `Tween`; full flow visually equivalent; typecheck/test/lint/build.
  - Commit: `refactor(camera): use animation mixer and curve`

- [ ] **T3.5.3 — Offline atlas bake: coverage + unwrap measurement**
  - Extend `scripts/prepare-coupe.py` (xatlas already used) to write:
    - `public/models/coupe-atlas.png` coverage texture (512², same packed area semantics as
      `buildAtlas`),
    - `public/models/coupe-atlas.json` with seams/metadata,
    - unwrap geometry only if it fits budget.
  - Measure baked unwrap size. Current reference: 7,646 body triangles → 22,938 vertices × 20 B
    ≈ 458 KB raw. **Stop and ask** if it cannot be compressed under the agreed budget.
  - Do not change runtime yet; this item is the asset pipeline + measurement.
  - Acceptance: script runs from project root; outputs are deterministic; size report recorded in
    `docs/stage-3.5-atlas.md`; `coupe-game.glb` still builds/loads.
  - Commit: `build(assets): bake wash atlas coverage and measure unwrap`

- [ ] **T3.5.4 — Runtime atlas loader; delete runtime rasterizer**
  - Replace the rasterization in `src/stages/wash/atlas.ts` with loading the baked `DataTexture` and
    (if approved) baked unwrap `BufferGeometry`.
  - `surface-dirt.ts` / `view-wash.ts` keep their public contracts; only the atlas source changes.
  - If T3.5.3 showed the unwrap is too large, keep runtime unwrap generation and load only coverage;
    document the decision.
  - Acceptance: no rasterization loops in runtime atlas; wash visuals identical; typecheck/test/lint/
    build; dev smoke wash front/back.
  - Commit: `refactor(wash): load baked atlas without runtime rasterizer`

- [ ] **T3.5.5 — Stage 3.5 verification**
  - `docs/stage-3.5-verification.md`: before/after bundle size, atlas size, startup timing, full-flow
    smoke, stop conditions.
  - Archive `task.md` to `tasks/phase-3.5.md`; update `plan.md` change log.
  - Commit: `docs: record stage 3.5 threejs native pass`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
# dev smoke: full flow + background/resume + mute
```

## Notes / risks

- `AnimationMixer` adds ~20–30 KB; measure and report.
- Atlas unwrap size is the main risk; do not force it into Meta 1.8 MB.
- Keep `wash-fx.ts` SVG jet and HUD untouched in this stage.
- One writer per file. Do not run two subagents editing `src/app.ts` concurrently.
- If a requirement is unclear, stop and ask; do not invent.
