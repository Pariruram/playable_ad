# Stage 4 verification — Assets + performance

Date: 2026-12-02  
Previous: Stage 3.5 complete (`322752b`)  
Stage plan: `task.md` (T4.1–T4.8; T4.5 this doc); detail in `docs/stage-4-assets.md` + `docs/stage-4-performance.md`.

**Stage 4 is complete.** This is a docs-only verification record; no source, asset, or package changes
were made for it. Budgets reference plan §5.

## Stage 4 commits

| Task | Commit | Subject |
| --- | --- | --- |
| T4.1 | `1db472e` | `build(assets): optimize runtime coupe model` |
| T4.2 | `294bfa0` | `test(assets): validate optimized runtime model` |
| T4.3 | `989fd53` | `perf(renderer): precompile shaders and adapt pixel ratio` |
| T4.4 | `c130590` | `docs: defer async readback with evidence` |
| T4.6 | `455e43a` | `perf(finale): cull night road until launch` |
| T4.7 | `497b94b` | `fix(car): restore damage through attribute API` |
| T4.8 | `91d08a8` | `perf(wash): merge washer static geometry` |
| T4.5 | (this commit) | `docs: record stage 4 assets and performance` |

Docs-only planning commits (`fa4be2e`, `9968a49`, `e337473`) preceded the implementation commits.

## T4.1 — asset optimization pipeline + optimized GLB

- Reproducible Node pipeline `scripts/optimize-model.mjs`, `npm run assets:optimize`
  (`node scripts/optimize-model.mjs`; `--check` verify-only; optional `--input`/`--output`).
  `@gltf-transform/core` (`NodeIO`) + `@gltf-transform/functions` (`textureCompress`, `prune`, `dedup`,
  `quantize`) + `@gltf-transform/extensions` (`KHRMeshQuantization`) + `sharp`.
- Idempotent: a second run skips textures already at target size and reproduces **701,908 B**.
  `art/source/coupe.glb` (7.3 MB source) untouched; `scripts/prepare-coupe.py` remains the source pipeline.
- **No meshopt**: no `MeshoptDecoder` added; it would add JS for no size benefit. `KHR_mesh_quantization`
  is decoded natively by `GLTFLoader`, no new decoder. (`npm run assets:atlas` → `python scripts/bake-atlas.py`,
  from Stage 3.5, also exists and is unaffected.)
- Pipeline + verification evidence: `docs/stage-4-assets.md`.

## GLB size (T4.1)

`public/models/coupe-game.glb`, all values measured:

| | Before | After |
| --- | --- | --- |
| total | **1,517,776 B** (1,481.8 KiB) | **701,908 B** (685.5 KiB) |
| BIN chunk | 1,508,676 B | 693,616 B |
| JSON chunk | 9,072 B | 8,264 B |
| total image bytes | 983,172 B | 296,452 B |
| geometry/indices | ~525,504 B | ~397,164 B |

Reduction **815,868 B (−53.8 %)**. Budget ≤800 KB (819,200 B; plan §5 “GLB raw ≤800 KB”, T4.1 ≤800 KB):
**met; 117,292 B headroom.**

## Texture sizes (all embedded, `image/jpeg`, no `uri`, no external URIs)

| Slot | Before | After |
| --- | --- | --- |
| `baseColorTexture` | JPEG 1280×1280, 400,770 B | JPEG **1024×1024, 190,652 B** |
| `metallicRoughnessTexture` | JPEG 768×768, 148,021 B | JPEG **512×512, 66,431 B** |
| `normalTexture` | PNG 768×768, 434,381 B | **JPEG 512×512 (q92, 4:4:4), 39,369 B** |

Single buffer, no `uri`. `extensionsUsed` / `extensionsRequired` = `["KHR_mesh_quantization"]`.

## Geometry (T4.1 + T4.7)

- **Quantization:** NORMAL 10-bit; TEXCOORD_0 / TEXCOORD_1 12-bit (normalized); **POSITION kept float32**.
  POSITION is deliberately not quantized: `KHR_mesh_quantization` POSITION needs a corrective node matrix,
  which `src/entities/car.ts` drops when re-parenting wheel meshes and editing body vertices in place.
  No node matrix/translation/scale introduced.
- **Preserved exactly:** nine named nodes `body`, `tire_front_l`, `tire_rear_l`, `tire_front_r`, `tire_rear_r`,
  `rim_front_l`, `rim_rear_l`, `rim_front_r`, `rim_rear_r` (no node joins, no renames); every `tire_*` keeps
  numeric `extras.center[3]`, `extras.radius`, `extras.outerX`; **`TEXCOORD_1` (`uv1`) on `body`**
  (7,936 verts, matching 7,936 POSITION verts); one material; embedded textures.
- **T4.2 runtime validation (`294bfa0`):** a small Node/Vitest check parses the optimized GLB and asserts
  body/tire/rim names, `TEXCOORD_1`, tire extras, embedded images, triangle count; `GLTFLoader.parseAsync`
  smoke loads all nine names with `position`/`normal`/`uv`/`uv1`; `createHero` finds `body` + `uv1`;
  `KHR_mesh_quantization` needs no extra decoder. Triangle count unchanged by optimization.
- **T4.7 interleaved/quantized attribute safety (`497b94b`):** `createHero` clean/damaged/`restore` now uses
  `getX/getY/getZ` + `setXYZ`, works for both `BufferAttribute` and `InterleavedBufferAttribute`, never writes
  the raw interleaved array (the optimized body `position` is interleaved, stride 7). Previously `restore(0)`
  corrupted `body.position`/`normal`/`uv`, producing 41 non-finite verts → ~119 NaN triangles in runtime
  `atlas.unwrap` and a `computeBoundingSphere` NaN `console.error`. See “T4.7 NaN” below.

## JS bundle size (measured `npm run build`, minified + gzip)

| Point | JS | gzip |
| --- | --- | --- |
| Stage 3.5 final (`36b2acd`; Stage 4 baseline `774.91 kB` / `206.65 kB`, task `774.91 kB`) | 774.91 kB | 206.65 kB |
| Stage 4 after T4.3 + T4.8 (commit `91d08a8`) | **777.30 kB** | **207.62 kB** |

Net **+2.39 kB / +0.97 kB gzip**; `npm run build` passes. Style: named ESM imports from `three`, addons by
file path, no WebGPU in the ad path, no Meshopt decoder, no new runtime coverage rasterizer; WebGL tree-shaking
path unchanged. Plan §5 target “JS minified ≤600 KB” is **not met** in Stage 4; final trimming/packaging is
Stage 5 (Meta single HTML ≤1.8 MB).

## T4.3 — shader precompile + adaptive DPR (`989fd53`)

### Shader precompile before first frame

- `src/app.ts` `createApp()`: after scene + lights + `PMREMGenerator`/`RoomEnvironment`, `createHero`, baked
  atlas `loadAtlasCoverage`, `createSurfaceDirt`, `createViewWash`, `createWashFx`, `createFinale`,
  `createTunePanel`, `await renderer.compileAsync(scene, camera);` **before returning** — before `loop.start()`
  and any `renderer.render`. `try/catch`: failure warns
  (`renderer.compileAsync failed; continuing without shader precompile.`); boot never blocks.
- **Loader kept until first rendered frame:** `main.ts` `boot()` does `app.start(); await app.ready;` then hides
  `#loading`; `ready` resolves in `frame()` after first `renderer.info.reset(); renderer.render(scene, camera);
  fx.render(renderer);`. Single native `renderer.setAnimationLoop` (`src/core/loop.ts`); no second loop.
- three 0.187 `compileAsync` = `compile(...)` + wait until every `program.isReady()`, `setTimeout(…, 10)`,
  `KHR_parallel_shader_compile` when present; only main `scene` is passed (offscreen wash scenes compile on
  first use). Read from `node_modules/three` source; inferred, not separately measured.
- Shader precompile is **not** re-run on pixel-ratio change or `resize()`.

### First-frame timing

- Mechanism in place (`compileAsync` before first frame + loader until first frame). **No numeric first-frame
  timing was captured in Stage 4**; nothing was measured on a mid device. Plan §5 targets first frame
  **≤1.5 s** on mid Android/iPhone and interactive **≤2.5 s**; FPS 60 stable 30 minimum on low-end.
  **First-frame timing on a mid device is deferred to Stage 7** (see Known gaps). No number is claimed here.

### Adaptive DPR (`src/core/quality.ts`, `src/core/renderer.ts`, `QUALITY` in `src/config.ts`)

- `QUALITY.pixelRatios = [1.65, 1.35, 1.15, 1]`, `maxDpr = 1.65`. Start `pixelLevel = 0`; effective ratio
  `min(pixelRatios[level], min(devicePixelRatio || 1, maxDpr))`; `setPixelRatio` clamps `[0.01, cap]`.
- **Step down one level at a time 1.65 → 1.35 → 1.15 → 1.0** when window average frame time is poor
  (`sample(dt*1000)` each frame; ignore `warmupMs=1000`; `windowMs=2000`; poor `> poorFrameMs=22` ms;
  `maxSampleMs=100`; non-finite/≤0 ignored).
- **Raise only one at a time with hysteresis** after `stepUpWindows=3` consecutive good windows
  (avg `< goodFrameMs=17` ms); disjoint thresholds + reset prevent oscillation; **never above the initial cap /
  level 0**. `resize()` re-applies `setPixelRatio` + `setSize` + `rig.setViewport`, no extra render pass; also on
  `window` `resize` and on `pixelLevel` change; hardware ratio 1 ⇒ effective ratio 1.
- Unit-tested (`tests/unit/quality.test.ts`).
- **T4.3 measured:** draw calls ~82 / triangles ~71,609 (whole frame via `renderer.info`, DEV `__ad.state()`,
  stripped in release); **pixelRatio 1 on DPR=1**; `renderer.info.autoReset=false`, `reset()` once per frame
  before main render, then `fx.render`; wash-internal offscreen passes run before reset, uncounted.

## T4.4 — async readback spike → **deferred; sync 330 ms remains** (`c130590`)

- **Decision: keep synchronous `renderer.readRenderTargetPixels`. No async path added.** `measure(): number`
  stays synchronous (`SurfaceDirt.measure`, `ViewWash.measure`, `readScore`); no contract changes.
- Read sites stay sync: `surface-dirt.measure()` (64×64 `small`, RGBA8 → packed16; `value = clamp(1-dirty/total)`;
  `onProgress`; `finish()` at `value >= 0.96`; `sampleUV()` 1×1); `view-wash.measure(camera)` (144×144 `view`,
  RGBA8 + `DepthTexture` not read; `g > 127` count; `sweep()` reuses `capture`). `targetMask` (512² `RedFormat`)
  sampled as texture, not read back.
- **Cadence unchanged:** `readScore` ≤ once/frame; immediate `needsRead`; otherwise `edited && time-lastRead >
  **330 ms**`; `ENOUGH = 0.9`; `baseline` on `turnDone`; `readScore()` same call stack (`wash.sweep`,
  `finishStroke`, `queue=[]`, `half`/`washDone`, `dirt.finish`, `setProgress`, `fx.celebration`, `audio`);
  frame order `dirt.dab → readScore → renderer.info.reset → render → fx.render → quality.sample`.
- **API check (three 0.187 `WebGLRenderer`, WebGL2):** `readRenderTargetPixelsAsync` **exists** and is typed;
  RGBA + `UnsignedByteType` satisfies the format/type gate in principle; compatibility **not** the blocker; no
  measured `IMPLEMENTATION_COLOR_READ_*`. Not verified against real GPU in this environment.
- **Why deferred (noticeable FSM complication + near-zero benefit):** synchronous progress semantics and
  ordering would need reordering/revalidation; shared scratch needs serialization (single in-flight + generation
  token + re-check `changed`/`finished`/`canWash`/side/state/camera/disposed + drop stale); `wash.sweep` /
  `dirt.finish` / `renderer.info` ordering; WebGL context-loss robustness (no `webglcontextrestored` handler;
  `WAIT_FAILED`/null-framebuffer; pending reads; `dispose`); **no concurrent reads; sync fallback required**;
  public contracts documented stable; **no added-jank evidence; no measured win**; tiny reads (64² + 144² + 1²)
  at 330 ms + on-demand. T4.4 stop conditions met → defer. Concrete guarded design sketch (**not applied**) in
  `docs/stage-4-performance.md`. **Sync readback at 330 ms kept.**
- Re-evaluate (Stage 7) only if async can be added with **identical measured progress + ordering**, no FSM
  complication, no jank, sync fallback, context-loss safe, `renderer.info` unchanged, **and** a measured win on
  real devices/WebViews. Wash progress measured unchanged (synthetic-tap `front` score matches pre-change).

## T4.6 — cull finale road until launch (`455e43a`)

- `nightRoad` constructed upfront but hidden: `setVisible(visible)`; hide `road`, `stars`, `ahead`, `behind`,
  and its point light until `finale.start()`; restore on start (`setVisible(true)`); finale visuals after launch
  unchanged; post-launch `advance` unchanged; `behind` only when `distance >= CHUNK`; hard-stop checked.
- Re-measured with dev `window.__ad.state()` (`drawCalls`, `triangles`), pixelRatio 1:
  **before ~82–83 / ~71.6k; after ~68–69 / ~67k.** Night road removes ~14 draw calls / ~4.5k triangles.
  Remaining cause (pre-existing, not night road): main scene ~26 / ~49k + washer viewmodel overlay `fx.render`
  ~43 / ~18k (measured; no art deleted). Full-flow smoke passed.

## T4.8 — merge washer static geometry (`91d08a8`)

- `createWasher`: after all static pieces are built into `gun`, merge static `Mesh` children **by material +
  geometry-attribute signature** (`mergeGeometries(..., false)`, `three/addons/utils/BufferGeometryUtils.js`,
  same approach as `garage.ts`); bake local matrix into a copy; identity-transform merged mesh; originals
  removed + disposed; temps disposed; materials shared unchanged; **no triangle reduction** (draw calls only).
- Preserved: `root`, `tilt`, `gun`, `nozzle` (not a mesh; `place()`/jet anchor); `gun.rotation.y=-0.53`; washer
  placement; animated `beads` untouched (scene children, own material, per-frame `drip`); construction order;
  look unchanged; no art deleted. `washer.place/drip/hide/render` unchanged; T4.4 readback cadence untouched;
  no FSM/`renderer.info` change; wash progress ordering unchanged. Loud failure if `mergeGeometries` returns
  null (scene unmutated, originals kept).
- Washer static pieces collapse to ≤10 merged static meshes + up to 5 animated `beads`.
- **Re-measure (A/B, identical harness; `renderer.info`; pixelRatio 1; n=6 @250 ms; steady-state):**
  `idle` washer visible ~68–69 / ~66,965–67,133 → **37 / 66,965**; `front` wash 69 / 67,133 → **37 / 67,133**.
  Numeric A/B pixel diff small (mean |Δ| ≈1–2/255; washer sway/drip timing + AA); shape/transforms/materials
  provably preserved. Visual screenshot check in dev smoke: merged washer intact.

## Draw calls / triangles (measured, `renderer.info`; dev `window.__ad.state()`; pixelRatio 1)

Whole-frame totals incl. washer viewmodel; wash-internal offscreen passes run before `renderer.info.reset()`,
uncounted. Steady-state samples.

| Stage | Point | Draw calls | Triangles |
| --- | --- | --- | --- |
| T4.3 | idle/wash baseline | ~82 | ~71,609 |
| after T4.6 road cull | idle/wash | ~68–69 | ~66,965–67,133 |
| **after T4.8 washer merge** | **idle** (washer visible) | **37** | **67,133** |
| **after T4.8 washer merge** | **front** wash (washer visible) | **37** | **67,133** |
| **after T4.8 washer merge** | **turn** (washer hidden) | **26** | **48,981** |

- **Draw-call target ≤60 (plan §5 / T4.6 / T4.8): MET** (idle/front **37**; turn **26**; before washer merge ~68–69).
- **Triangle target ≤50k (plan §5): MET during gameplay** — e.g. turn **48,981**; main scene ~49k + washer ~18k
  at idle/wash.
- **Accepted exception at idle/front:** **67,133 > 50k** because the **washer viewmodel** adds **~18k triangles**
  (main scene ~49k + washer ~18k + effects; washer overlay ~11–15 merged/animated calls after merge).
  **Documented, not hidden.** No art deleted; triangle counts unchanged by washer merge; no blind art removal
  (T4.6/T4.8). T4.8 accepts triangles above 50k with the measured exception; draw calls met.

## T4.7 — NaN / attribute API (`497b94b`)

- `createHero` (`src/entities/car.ts`) rewritten clean/damaged/`restore` via `getX/getY/getZ` + `setXYZ`;
  works for `BufferAttribute` + `InterleavedBufferAttribute`; never writes raw interleaved array; reads
  `vertices.count`; scoped to position; `uv1` handling safe.
- Finite-value assertions in `tests/unit/model.test.ts` after `createHero`: `body` `position`, `normal`, `uv1`
  finite; no NaN `atlas.unwrap` vertices.
- **Measured after fix: body position non-finite = 0; body normal non-finite = 0; body `uv1` non-finite = 0;
  `atlas.unwrap` non-finite = 0.** `computeBoundingSphere(): Computed radius is NaN` warning **gone**.
  (Previously recorded pre-existing in T4.6 / `docs/stage-4-performance.md`, to be fixed here in T4.7; now fixed.)
- Wash flow unchanged; `npm run typecheck/test/lint/build` green. Wash-atlas `atlas.unwrap` runtime
  `BufferGeometry` still `frustumCulled=false`; NaN triangles no longer produced.

## Checks (Stage 4 close)

- **`npm run test`: 6 test files / 28 tests, all green** (`vitest run`; unit: adapters, cta, lifecycle, model,
  mraid, quality; includes T4.2 model validation, T4.3 quality, T4.7 finite checks).
- **`npm run typecheck`, `npm run lint`, `npm run build` green.** (`npm run check`.)
- **`npm run assets:optimize`** exists (`node scripts/optimize-model.mjs`; reproducible; verifies
  nodes/uv1/extras/embedded; `--check`); output `verified: 9 nodes, uv1 7936 verts, 1 material, 3 embedded
  textures`, `result: 1517776 B -> 701908 B (53.8% smaller)`. **`npm run assets:atlas`** exists
  (`python scripts/bake-atlas.py`; `public/models/coupe-atlas.png` + `coupe-atlas.json`).
- **No source / asset / package changes** for this verification record; no `src/`, `public/`, `art/`, `scripts/`,
  `tests/`, `package*.json`, or build-config edits in T4.5.

## Dev smoke

- **Dev smoke passed:** idle; **wash front 50%**; turn; **no console errors**; screenshot showed **merged washer
  intact**. Cold load; full flow idle → wash front → turn → wash back → tune ×3 → launch → CTA smoke previously
  green; background/resume unaffected. Wash progress measured unchanged vs pre-change. No console `NaN`
  `computeBoundingSphere` error after T4.7. (`npm run dev`, preview adapter; headless Chromium SwiftShader
  WebGL2 ~900×700 pixelRatio 1 for measurement harness; harness outside repo; no dev server left running.)

## Known gaps (carried forward; documented, not hidden)

1. **Meta single-file total not yet packaged — Stage 5.** GLB now 701,908 B (≤800 KB) and JS 777.30 kB, but the
   final **Meta single self-contained HTML ≤1.8 MB** total (JS + inlined GLB + inlined atlas + assets) is **not
   yet measured/packaged**; `build-ad.mjs` / `audit-playable.mjs` packaging and final size report are Stage 5.
   Plan §5 JS-minified ≤600 KB target not met in Stage 4 (777.30 kB). No claim of Meta-budget compliance here.
2. **First-frame timing not benchmarked on a mid device — Stage 7.** `compileAsync` + loader-until-first-frame
   mechanism in place; **no numeric first-frame/interactive ms captured in Stage 4**; plan targets first frame
   ≤1.5 s / interactive ≤2.5 s on mid Android/iPhone, 60 fps (30 min on low-end); real-device/network-WebView
   measurement and perf/size report are Stage 7. No FPS number claimed.
3. **`CTA_URL` TBD.** `CTA_URL` from build env; not invented; **not set** in this repo. Preview CTA no-op
   without it; **release MRAID builds must fail when `CTA_URL` is empty** (Stage 5). Plan §10 stands.
4. **Triangle idle exception.** Idle/front **67,133 triangles > 50k** because the **washer viewmodel** adds
   **~18k triangles**; draw-call ≤60 met; triangle ≤50k met during gameplay (e.g. turn 48,981) but **not at
   idle/front**; documented accepted exception; **not hidden**; no art deleted. (`docs/stage-4-performance.md`.)
5. **T4.4 async readback deferred.** Sync `readRenderTargetPixels` + **330 ms** cadence kept; **sync 330 ms
   remains**; re-evaluate Stage 7 with measured evidence. (`docs/stage-4-performance.md`.)

## Verification commands (Stage 4 DoD)

```bash
npm run assets:optimize      # reproducible GLB optimization + verify (also: node scripts/optimize-model.mjs --check)
npm run assets:atlas         # python scripts/bake-atlas.py (wash coverage atlas; Stage 3.5)
npm run typecheck
npm run test                 # 6 files / 28 tests
npm run lint
npm run build                # JS 777.30 kB / 207.62 kB gzip; passes
# dev smoke: cold load; idle; wash front 50%; turn; no console errors; merged washer intact; background/resume
# rendering metrics (dev only, stripped in release): window.__ad.state().drawCalls / .triangles; pixelRatio steps
```
