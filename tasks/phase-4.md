# Stage 4 — Assets + performance

Active stage: **4 of 7**  
Plan: `plan.md`  
Previous: Stage 3.5 complete (`322752b`)  
Subagent model: **`opencode/hy4-flash-free`** (“Hy4 flash Free”)  
Rule: **one checklist item = one commit**.

## Context

Current runtime GLB: `public/models/coupe-game.glb` = **1,517,776 B**.
Meta single-HTML target is ≤1.8 MB; the GLB must shrink to **≤800 KB** before inlining.
Current JS build: ~774.91 KB minified / 206.65 KB gzip. Native loop, camera mixer and
coverage-only atlas are already in place.

Source model: `art/source/coupe.glb` (7.3 MB, never shipped).
Coverage: `public/models/coupe-atlas.png` (80,682 B) + `coupe-atlas.json` (249 B).

## Checklist

- [x] **T4.1 — Asset optimization pipeline + optimized GLB**
  - Add a reproducible Node pipeline (prefer `@gltf-transform/core` + `functions` + `sharp`;
    `gltf-transform` CLI is acceptable) under `scripts/`.
  - Optimize `public/models/coupe-game.glb` to **≤800 KB**:
    - textures: baseColor ≈1024 JPEG, metallicRoughness ≈512 JPEG, normal ≈512 (PNG/JPEG);
    - geometry: quantize POSITION/NORMAL/TEXCOORD_0/TEXCOORD_1 if it preserves rendering;
    - prune/dedup; do not join nodes or rename nodes.
  - Preserve exactly:
    - node names `body`, `tire_front_l/rear_l/front_r/rear_r`, `rim_front_l/...`;
    - tire extras `center`, `radius`, `outerX`;
    - `TEXCOORD_1` (`uv1`) on the body;
    - one material, embedded textures, no external URIs.
  - `art/source/coupe.glb` is untouched; `scripts/prepare-coupe.py` remains the source pipeline.
  - Add `npm run assets:optimize`.
  - Acceptance: output ≤800 KB; `@gltf-transform inspect` or a Node check confirms nodes/uv1/extras;
    `docs/stage-4-assets.md` records before/after sizes and texture dimensions.
  - Commit: `build(assets): optimize runtime coupe model`

- [x] **T4.2 — Runtime validation for the optimized GLB**
  - Add a small Node or Vitest check that parses the optimized GLB and asserts:
    body/tire/rim names, `TEXCOORD_1`, tire extras, embedded images, triangle count.
  - Ensure `GLTFLoader` still loads it and `createHero` finds `body` + `uv1`.
  - If quantization requires `KHR_mesh_quantization`, verify GLTFLoader handles it without a new
    decoder. If meshopt is used, add and measure `MeshoptDecoder`; if it breaks the size budget, stop
    and remove it.
  - Acceptance: check passes; `npm run typecheck/test/lint/build`; dev smoke of the car loads.
  - Commit: `test(assets): validate optimized runtime model`

- [x] **T4.3 — Shader precompile + adaptive DPR**
  - Before the first frame, `await renderer.compileAsync(scene, camera)`; keep the loader until the
    first rendered frame.
  - Add a small quality controller: start at pixel ratio 1.65, step down 1.35 → 1.15 → 1.0 when the
    average frame time is poor; raise only with hysteresis, never above the initial cap.
  - Keep `renderer.setAnimationLoop`; do not add a second loop.
  - Acceptance: typecheck/test/lint/build; loader hides after first frame; dev smoke; report draw
    calls/triangles and the pixel-ratio steps.
  - Commit: `perf(renderer): precompile shaders and adapt pixel ratio`

- [x] **T4.4 — Async readback spike (measure/defer with evidence)**
  - Evaluate `renderer.readRenderTargetPixelsAsync` for `surface-dirt.measure()` and
    `view-wash.measure()` (both read RGBA/UnsignedByte targets).
  - If it can be added without changing progress semantics or adding jank, implement a guarded
    async path (no concurrent reads; fall back to sync).
  - If it complicates the FSM noticeably, **stop and document**: keep sync at the current 330 ms
    cadence and record the reason in `docs/stage-4-performance.md`.
  - Acceptance: typecheck/test/lint/build; measured wash progress unchanged.
  - Commit: `perf(wash): use async readback where supported` **or**
    `docs: defer async readback with evidence`

- [x] **T4.6 — Cull finale road until launch; re-measure budgets**
  - T4.3 measured ~82 draw calls / ~71,609 triangles at idle/wash. `nightRoad` is constructed upfront
    and visible during wash; hide it until `finale.start()`.
  - Add `setVisible(visible)` to `nightRoad` and hide `road`, `stars`, `ahead`, `behind`, and its point
    light until launch; restore on start. Do not change the finale visuals after launch.
  - Re-measure idle/wash with `window.__ad.state()` (`drawCalls`, `triangles`). Target ≤60/≤50k.
    If still over, document the remaining cause and the accepted exception; do not blindly delete art.
  - If the pre-existing `atlas.unwrap` bounding-sphere NaN warning is easy to fix safely, fix it in
    this item; otherwise record it for Stage 6.
  - Acceptance: idle/wash draw calls/triangles reported before/after; full flow smoke; typecheck/test/
    lint/build.
  - Commit: `perf(finale): cull night road until launch`
  - Measured (dev `window.__ad.state()`, steady-state idle + `front` wash, pixelRatio 1):
    before ~82–83/~71,609; after ~68–69/~66,965–67,133. Night road removes ~14 draw calls / ~4.5k
    triangles. **Target ≤60/≤50k not met; remaining cause is pre-existing, not night road:** main
    scene ~26/~49k + washer viewmodel overlay `fx.render` ~43/~18k (measured; no art deleted). 
    `behind` only when `distance >= CHUNK`. Post-launch `advance` unchanged; `setVisible(true)` at
    `finale.start()` restores `road`/`stars`/`ahead`/`behind`/point light (hard-stop checked).
  - `atlas.unwrap` bounding-sphere NaN warning **left for Stage 6** (not trivially fixable w/o
    masking): `createHero` (`src/entities/car.ts`) `restore()` writes raw `vertices.array` on an
    `InterleavedBufferAttribute` (`stride` 7) at `index*3` and scans `array.length`, corrupting
    `body` `position` (41 non-finite verts) → ~119 NaN triangles in runtime `atlas.unwrap` → NaN
    `boundingSphere`. Pre-existing; verified empirically (Node/Vitest + renderer source); not silenced.

- [x] **T4.7 — Fix car damage for interleaved/quantized attributes**
  - Rewrite `createHero` clean/damaged/restore using `getX/getY/getZ` + `setXYZ`, so it works for both
    `BufferAttribute` and `InterleavedBufferAttribute`; never write the raw interleaved array.
  - Add finite-value assertions to `tests/unit/model.test.ts` after `createHero`: body position,
    normal and `uv1` components finite; no NaN `atlas.unwrap` vertices.
  - Acceptance: no NaN body vertices; wash flow unchanged; typecheck/test/lint/build.
  - Commit: `fix(car): restore damage through attribute API`

- [x] **T4.8 — Merge washer static geometry**
  - T4.6 measured the washer viewmodel overlay at ~43 draw calls / ~18k triangles.
  - Merge static meshes inside `gun` by material (same approach as `garage.ts`), preserving `root`,
    `tilt`, `gun`, nozzle and animated beads. Do not change the look.
  - Re-measure idle/wash draw calls. Target ≤60. Triangles may stay above 50k; document the measured
    exception instead of deleting art.
  - Acceptance: draw calls reduced; full flow smoke; typecheck/test/lint/build.
  - Commit: `perf(wash): merge washer static geometry`

- [x] **T4.5 — Stage 4 verification**
  - `docs/stage-4-verification.md`: GLB before/after, JS size, texture sizes, first-frame timing,
    draw calls/triangles, pixel-ratio behavior, full-flow smoke.
  - Archive `task.md` to `tasks/phase-4.md`; update `plan.md` change log.
  - Commit: `docs: record stage 4 assets and performance`

## Verification commands

```bash
npm run assets:optimize
npm run typecheck
npm run test
npm run lint
npm run build
# dev smoke: cold load, full flow, background/resume
```

## Notes / risks

- Do not replace `public/models/coupe-game.glb` until the optimized file passes the node/uv1/extras
  check and a dev smoke.
- If the GLB cannot reach 800 KB without visible damage, stop and report the exact texture/geometry
  budget.
- No Meshopt decoder unless it earns its size; quantization first.
- One writer per file. Do not edit `src/app.ts` from two subagents concurrently.
- `CTA_URL` remains TBD; do not invent it.
