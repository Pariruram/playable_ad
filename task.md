# Stage 8 / T8.7 — Split wash overlay and particles

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.6 (`5d89c05`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`src/stages/wash/wash-fx.ts` (276 lines) mixes SVG/DOM overlay (jet/water/spray/core/flow, glints,
shine), a 3D `InstancedMesh` particle pool, and washer orchestration. Split into an overlay view, a
particles system, and a slim composition. `WashFx` API used by `WashStage` must stay identical.

## Checklist

- [ ] **T8.7 — Split wash overlay and particles**
  - Create `src/stages/wash/wash-overlay-view.ts`:
    - `WashFxElements` (jet/water/spray/core/flow/sparks/shine) moved/exported.
    - `setJet(frame)` / `hideJet()` with exact `viewBox`, `water` attrs `x1,x2,y1,y2`,
      `center` `M/Q`, `spray` `M/Q/L/Q/Z`, `length > 7`, `spread = min(17, 3.5 + length*0.047)`,
      `spreadMid = spread*0.35`, `bend = sin(now*0.023)*2.1`, `mid = tip + d*0.54`,
      `hidden` semantics.
    - `celebrate(projected)` with 8 exact world places projected by caller, `.glint` svg
      (`viewBox 0 0 30 30`, exact path, `--s 56/30/39`, `--d 0.06 + i*0.11s`), `shine.hidden=false`.
    - `dispose()`: hide jet, remove appended glints, reset shine (no CSS/HUD edits).
    - No 3D, no scene, no washer, no bus, no listeners.
  - Create `src/stages/wash/wash-particles.ts`:
    - `Drop` pool `count = 84`, `SphereGeometry(1,7,5)`, `MeshBasicMaterial "#a6efff"`,
      opacity `0.83`, `depthWrite:false`, `transparent`, `DynamicDrawUsage`, `renderOrder=4`,
      `frustumCulled=false`, `scene.add` once.
    - `burst(at, toward, density)` exact RNG order: life `0.2 + rand*0.33`,
      scale `0.013 + rand*0.026`, offset `0.045`, velocity `0.38 + rand*1.25` plus
      `(rand-0.5)*2.7`, `0.48 + rand*1.93`, `(rand-0.5)*2.5`.
    - `update(dt)` exact: life, `p += v*dt`, `v.y -= dt*6`,
      `size = scale * min(1, (life/max)*2.7)`, `scaleY = size*1.48`,
      orientation `setFromUnitVectors(up, v.normalize())`, compaction,
      `pool.count = rendered`, `needsUpdate` only when `rendered > 0`.
    - `projectToCss(camera, position, width, height)` NDC -> CSS pixels (top-left, no DPR).
    - `dispose()`: `scene.remove(pool)`, `pool.dispose()`, `poolMaterial.dispose()`.
  - Slim `src/stages/wash/wash-fx.ts`:
    - keep exact public `WashFx`, `WashFxElements`, `WashFxState`, `createWashFx` and
      `frame/celebration/render/state/dispose`;
    - keep washer orchestration: `nozzleWidth = min(126, max(72, w*0.2), h*0.242)`,
      `scale = 2*nozzleWidth/112`, aim/impact/screen/idleAim, sway/bob, baseX/baseY,
      targetAngle, first-show snap (`pitch=0.5`), `k = 1-exp(-26*max(dt,0.011))`,
      `maxBarrel`, `wantPitch` clamps, `washer.place/drip/hide`;
    - `dt = min(0.045, max(0, (now-(last||now))/1000))`;
    - emission `emit > 0.022 || !shown`, `emit=0`, `toward`, `burst(impact, toward, 7)`,
      `shown=1`; else `shown=0`; particle `update(dt)` **every frame** after emission;
    - `canWash=false` branch: `washer.hide()`, hide jet, `visible=false`, `shown=0`;
    - `render` = `washer.render`; `state` = `{...washer.state(), visible}`;
    - `dispose` = particles + overlay + washer.
  - Do not change `wash-stage.ts`, `wash-meter`, `surface-dirt`, `view-wash`, shaders, washer
    modules, HUD markup, `src/ui/styles.css`, `src/audio`, flow, camera, app.
  - Acceptance: typecheck/test/lint/build/E2E; jet/spray/spark/celebration/washer visuals identical;
    render order and particle physics unchanged; no leaks; size delta reported.
    **Never remove working code/features/visuals to fit the size number.**
  - Commit: `refactor(wash): split wash overlay and particles`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `screen` is already CSS px; do not project it again.
- Projection uses `innerWidth/innerHeight`, not `documentElement.clientWidth` or DPR.
- `pool` is in the main scene and rendered during the main pass; only the washer is a second pass.
- Keep `Math.random` call order exactly (rain particles look identical).
- `.glint` nodes are appended to `#sparks`; dispose must remove only the ones this view appended.
- No CSS file was created for FX; keep styles in `src/ui/styles.css`.
