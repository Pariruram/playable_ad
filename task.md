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

- [ ] **T3.5.3 — Coverage-only offline atlas bake**
  - Add `scripts/bake-atlas.py` (Python 3.11 + numpy + Pillow, both installed) that:
    - reads `public/models/coupe-game.glb` directly (no trimesh/xatlas/.pydeps),
    - applies the exact hood/fender damage from `src/entities/car.ts` to body positions,
    - rasterizes 512² RGBA coverage with packed16 area in RG (same semantics as `buildAtlas`),
    - writes `public/models/coupe-atlas.png` and `coupe-atlas.json`
      (`size`, `pad`, `triangles`, `occupied`, `maxDensity`, UV1 params).
  - Do **not** bake unwrap: 22,938 vertices × 20 B = 458,760 B raw; zlib 306,032 B; quantized
    171,953 B — too large for Meta single HTML. Runtime unwrap stays.
  - Add `npm run assets:atlas` → `python scripts/bake-atlas.py`.
  - Do not change runtime yet; this item is the asset pipeline + measurement.
  - Acceptance: script runs from project root; outputs deterministic; metadata matches current atlas
    (occupied ≈ 79,766, triangles 7,646); `docs/stage-3.5-atlas.md` records size/measurements;
    `coupe-game.glb` still builds/loads.
  - Commit: `build(assets): bake wash atlas coverage`

- [ ] **T3.5.4 — Runtime atlas loader; remove coverage rasterizer**
  - `src/stages/wash/atlas.ts`: load `coupe-atlas.png` with `TextureLoader`
    (`flipY=false`, `colorSpace=NoColorSpace`, `NearestFilter`) and keep unwrap generation from
    `uv1`. Remove only the coverage rasterization/claims block and unused `seams` output.
  - `createSurfaceDirt` receives the baked coverage texture; `surface-dirt.ts` / `view-wash.ts`
    public contracts stay stable.
  - Keep the damaged-position assumption: the bake already matches `createHero` damage.
  - Acceptance: no coverage rasterization loops in runtime; wash visuals and `measure()` behavior
    identical; typecheck/test/lint/build; dev smoke wash front/back.
  - Commit: `refactor(wash): load baked atlas coverage`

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
