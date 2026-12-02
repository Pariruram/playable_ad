# Stage 4 — performance (T4.3 + T4.4)

Status: T4.3 complete (`989fd53`); **T4.4 deferred** (docs-only). No source / asset / package changes.
Numbers below are read from code or reported for T4.3; nothing new was measured in this task.

## T4.3 — shader precompile + adaptive DPR (`989fd53`)

### `renderer.compileAsync` before first frame

- `src/app.ts` `createApp()`: after scene + lights + `PMREMGenerator`/`RoomEnvironment`, `createHero`, baked
  atlas `loadAtlasCoverage`, `createSurfaceDirt`, `createViewWash`, `createWashFx`, `createFinale`,
  `createTunePanel`, and the DEV hook, it runs `await renderer.compileAsync(scene, camera);` **before
  returning** — i.e. before `loop.start()` and any `renderer.render`.
- Wrapped in `try/catch`: failure → `console.warn("renderer.compileAsync failed; continuing without
  shader precompile.", error)`; boot never blocks on it.
- Loader kept until first rendered frame: `main.ts` `boot()` does `app.start(); await app.ready;` then hides
  `#loading`. `ready` resolves in `frame()` after the first `renderer.info.reset(); renderer.render(scene,
  camera); fx.render(renderer);` (`firstFrame` flag). Single native `renderer.setAnimationLoop`
  (`src/core/loop.ts`); no second loop.
- three 0.187 `WebGLRenderer.compileAsync(scene, camera)` = `compile(...)` + wait until every `program.isReady()`,
  `setTimeout(…, 10)`, uses `KHR_parallel_shader_compile` when present; only the main `scene` is passed, so
  offscreen wash scenes compile on first use. (Read from `node_modules/three/src/renderers/WebGLRenderer.js`;
  inferred from code, not separately measured.)

### Adaptive DPR (`src/core/quality.ts`, `src/core/renderer.ts`, `QUALITY` in `src/config.ts`)

- `QUALITY.pixelRatios = [1.65, 1.35, 1.15, 1]`, `maxDpr = 1.65`. Start `pixelLevel = 0`; step down one at a
  time **1.65 → 1.35 → 1.15 → 1.0**; raise only one at a time with hysteresis; never above initial cap / level 0.
- Effective ratio `min(pixelRatios[level], min(devicePixelRatio || 1, maxDpr))`; `setPixelRatio` clamps
  `[0.01, cap]`; `resize()` re-applies `setPixelRatio` + `renderer.setSize` + `rig.setViewport`, no extra render
  pass; also on `window` `resize` and on `pixelLevel` change; shader precompile is not re-run. Hardware ratio 1
  ⇒ effective ratio 1.
- `quality.sample(dt * 1000)` each frame; ignore `warmupMs=1000`; `windowMs=2000`; step down when window avg >
  `poorFrameMs=22`; step up after `stepUpWindows=3` consecutive good windows (avg < `goodFrameMs=17`);
  disjoint thresholds + reset prevent oscillation; `maxSampleMs=100`; non-finite/≤0 ignored. Unit-tested
  (`tests/unit/quality.test.ts`).
- `renderer.info.autoReset = false`; `renderer.info.reset()` once per frame before main render, then `fx.render`;
  totals from `renderer.info.render.*` (DEV-only `__ad.state()`; `import.meta.env.DEV`, stripped in release).

### T4.3 reported metrics

- Draw calls **~82**, triangles **~71,609** (whole frame via `renderer.info`; `__ad.state().drawCalls` / `.triangles`).
- **pixelRatio 1 on DPR=1.**
- (Plan §5 budgets ≤60 draw calls / ≤50k triangles are separate targets; these are recorded values.)
- **Pre-existing warning:** `THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position"
  attribute is likely to have NaN values.` on `atlas.unwrap`. `atlas.unwrap` is a runtime `BufferGeometry` from
  `buildAtlas()` (`src/stages/wash/atlas.ts`); meshes using it set `frustumCulled = false`. Warning pre-exists
  T4.3; not silenced; unrelated to readback. (three logs it via `console.error`.)
- **T4.6 re-check → left for Stage 6 (not trivially safe to fix here; verified, not guessed).** The NaN is real
  and upstream. Raw `coupe-game.glb` `body` `POSITION` is finite, but `createHero` (`src/entities/car.ts`)
  applies hood/fender damage and `restore(0)` by writing raw `vertices.array`. `body` `position` is a three
  **`InterleavedBufferAttribute`** (`stride` 7; `KHR_mesh_quantization` interleaved layout), yet `restore()`
  reads `clean[at]`/`clean[at+1]`/`clean[at+2]` at `index*3`, writes `damaged[at…+2]`, and loops `index` over
  `clean.length` (the full interleaved buffer, not `count*3`) — corrupting `position` **and** adjacent
  `normal`/`uv` slots. Result: **41 non-finite verts in `body.geometry`** → **~119 NaN triangles** in runtime
  `atlas.unwrap` (7616 tris) → `computeBoundingSphere()` NaN center + `NaN` radius → the warning (three logs
  it via `console.error`). NaN triangles render no fragments; `frustumCulled=false`; `atlas.unwrap` is a
  single-object offscreen pass, so visuals/readback are unaffected today. A trivial `atlas`-only filter would
  **mask** the real `createHero` corruption (which also leaves NaN in rendered `body`); the correct fix is in
  `createHero` (use `getX/getY/getZ` + `setXYZ`, read `vertices.count*3`, scope to position), which changes
  car rendering and is out of T4.6 scope. **Recorded for Stage 6.**

## T4.4 — async readback spike → **defer**

**Decision: keep sync `readRenderTargetPixels`. No async path added.** T4.4 task text: implement async only if it
"can be added without changing progress semantics or adding jank"; otherwise "stop and document … keep sync at
the current 330 ms cadence"; acceptance "measured wash progress unchanged". Conditions not met → defer.
(commit `docs: defer async readback with evidence`.)

### Read sites today (all synchronous)

- `surface-dirt.measure()` (`src/stages/wash/surface-dirt.ts`): `pass(small, render(reduce))`, then
  `renderer.readRenderTargetPixels(small, 0, 0, 64, 64, bytes)`; `small` = `WebGLRenderTarget(64, 64, RGBAFormat,
  UnsignedByteType, …)` (`SMALL = 64`), `bytes = Uint8Array(64*64*4)`; packed16 unpack → `value = clamp(1 -
  dirty/total, 0, 1)`; `changed` cleared at start; `onProgress(value)`; `finish()` at `value >= 0.96`. Sync
  `sampleUV()` also reads 1×1 `pixel`. `targetMask` (`RedFormat`) is sampled as a texture, not read back.
  Note: `SurfaceDirt.measure` is part of the contract but not called in `src/app.ts`.
- `view-wash.measure(camera)` (`src/stages/wash/view-wash.ts`): `capture(camera)`, then
  `renderer.readRenderTargetPixels(view, 0, 0, 144, 144, rgba)`; `view` = `WebGLRenderTarget(144, 144, …,
  depthBuffer: true)`, color `RGBAFormat` + `UnsignedByteType`, plus separate `DepthTexture(UnsignedIntType)`
  (not read); `rgba = Uint8Array(144*144*4)`; count `g > 127`, `1 - dirty/(255*count)`. `sweep()` reuses
  `capture`. **This is what `src/app.ts` calls.**
- Cadence (`src/app.ts` `readScore`, called ≤ once/frame): immediate `needsRead` (stroke end, intro `introDone`,
  `resize` while `front`/`back`, `turnDone` baseline, DEV `__ad.score()`/`paintView()`); otherwise `edited &&
  time - lastRead > 330` → **330 ms**. `readScore` is **synchronous `number`**; `lastScore`; `ENOUGH = 0.9`;
  `baseline = wash.measure(camera)` on `turnDone`; `if (baseline >= ENOUGH) readScore()`. `dirt.dab(queue,…)`
  runs just before. `readScore` on threshold `lastScore >= ENOUGH`: `finishStroke()`, `queue = []`,
  `wash.sweep(camera)`, then dispatch `half` / (`washDone` + `dirt.finish()`), `setProgress`, `cleanAt`,
  `fx.celebration`, `audio`. Frame order: … `dirt.dab` → `readScore()` → `renderer.info.reset()` →
  `renderer.render(scene, camera)` → `fx.render(renderer)` → `quality.sample`. Wash-internal offscreen passes
  occur **before** `renderer.info.reset()`, i.e. not counted in `__ad.state()`.
- `surface-dirt.measure()` also feeds progress itself (`onProgress`, `finish()` → `onComplete`, `value >= 0.96`);
  in `app`, progress comes from `readScore`. Public contracts documented as stable (plan 3.5.3/3.5.4).

### API availability (three **0.187.0**, `WebGLRenderer`, WebGL2; no WebGPU in ad path per plan §1)

- **`renderer.readRenderTargetPixelsAsync` exists** on `WebGLRenderer`:
  `node_modules/three/src/renderers/WebGLRenderer.js` ~L3245; typed in `@types/three@0.187.0`
  `WebGLRenderer.d.ts`: `readRenderTargetPixelsAsync(renderTarget, x, y, width, height, buffer: TypedArray,
  activeCubeFaceIndex?, textureIndex=0): Promise<TypedArray>`. Described as async, non-blocking; three recommends
  it "whenever possible." Sync `readRenderTargetPixels` remains. (Also present on the separate WebGPU `Renderer`;
  unused here.) Not verified against real GPU `IMPLEMENTATION_COLOR_READ_*` in this environment.
- Mechanism (three 0.187 source): bind framebuffer; `gl.createBuffer()` + `PIXEL_PACK_BUFFER`;
  `gl.bufferData(…, STREAM_READ)`; `gl.readPixels(x, y, w, h, format, type, 0)`; unbind `PIXEL_PACK_BUFFER`;
  restore currently bound framebuffer; `gl.fenceSync(SYNC_GPU_COMMANDS_COMPLETE)`; `gl.flush()`;
  `await probeAsync(gl, sync, 4)` polling `gl.clientWaitSync(…, SYNC_FLUSH_COMMANDS_BIT, 0)` every **4 ms**
  (`WAIT_FAILED` rejects; source comment says 8 ms but code passes 4; `TIMEOUT_EXPIRED` retries); then
  `gl.getBufferSubData(PIXEL_PACK_BUFFER, 0, buffer)`; `gl.deleteBuffer` + `gl.deleteSync`; returns `buffer`.
- Rejects (async throws; sync only logs + returns): not `isWebGLRenderTarget`; out-of-range bounds
  (`x ≥ 0 && x ≤ width-w && y ≥ 0 && y ≤ height-h`); **unreadable format**; **unreadable type**.
- Format/type gate (`getReadableState` + `WebGLCapabilities`): `textureFormatReadable` → `format === RGBAFormat`
  **or** `convert(format) === gl.IMPLEMENTATION_COLOR_READ_FORMAT` (error text: "RGBA or implementation defined
  format"); `textureTypeReadable` → `type === UnsignedByteType` **or** `FloatType` **or** `HalfFloatType` with
  `EXT_color_buffer_half_float`/`EXT_color_buffer_float` **or** `convert(type) ===
  gl.IMPLEMENTATION_COLOR_READ_TYPE` (error text: "UnsignedByteType or implementation defined type").
- **No concurrency control, no cancellation, no WebGL context-loss check in three 0.187 async path.** If
  `__webglFramebuffer` is null it silently resolves `undefined` with `buffer` untouched. Caller-supplied `buffer`
  is required; safe reuse across frames requires caller serialization. `textureIndex` selects MRT attachment;
  `activeCubeFaceIndex` for cube targets. (Depth is read only via a depth target, not relevant here.)

### Format compatibility — both targets qualify

| target | size | format | type | notes |
| --- | --- | --- | --- | --- |
| `surface-dirt.small` | 64×64 (`SMALL`) | `RGBAFormat` | `UnsignedByteType` | `NoColorSpace`, no mipmaps, no depth/stencil; read `(0,0,64,64)`, 16,384 B |
| `view-wash.view` | 144×144 | `RGBAFormat` (default) | `UnsignedByteType` (default) | `NoColorSpace`, no mipmaps, `depthBuffer: true`; read `(0,0,144,144)`, 82,944 B; depth `UnsignedIntType` attached, not read |
| `surface-dirt.pixel` | 1×1 | `RGBAFormat` | `UnsignedByteType` | sync `sampleUV`, not part of T4.4 scoring |
| `surface-dirt.targetMask` | 512² (`size`) | `RedFormat` | `UnsignedByteType` | **not read back**; sampled as texture. Not format-compatible with async readback anyway. |
| `view-wash.view.depthTexture` | 144² | `DepthFormat` + `UnsignedIntType` | `UnsignedIntType` | attached; **not read back**; not format-compatible. |

RGBA + UnsignedByte satisfies the gate in principle; compatibility is **not** the blocker. No measurement of
actual `IMPLEMENTATION_COLOR_READ_*` was taken.

### Why deferred (noticeable FSM/progress complication + near-zero benefit)

1. **Progress semantics.** `measure(): number` is synchronous (`SurfaceDirt.measure`, `ViewWash.measure`,
   `readScore`). `readScore()` uses the score **in the same call stack** to check `ENOUGH` / `0.96`, call
   `wash.sweep`, `finishStroke`, `queue=[]`, dispatch `half`/`washDone`, `setProgress`, `dirt.finish`,
   `fx.celebration`, `audio`; `baseline = wash.measure(...)` on `turnDone` then `if (baseline >= ENOUGH)
   readScore()`; `surface-dirt.measure` itself `onProgress` + `finish()`. Async makes these a tick (or more)
   later; stage/FSM state (`canWash()`, `side`, `front`/`back`, `turning`, `done`, `tune`) can change meanwhile;
   progress mapping `relative = max(0, score - baseline)/max(0.001, ENOUGH - baseline)`, `display`, 50/100
   halves would need reordering; `__ad.score()` would return a promise. Must guarantee **identical measured
   progress + ordering** (acceptance) — not shown.
2. **Serialization / revalidation.** Shared scratch `small`/`bytes`, `view`/`rgba`, `targetMask`, `dirt.target`;
   `changed` cleared at start of `measure`. No concurrent reads; a `dab`, `fill`, `reset`, `finish`, `sweep`,
   `resize`, camera move, FSM transition, `dirt.finish`, or `dispose` between issue and resolve can corrupt
   results or ordering. Needs single in-flight promise + generation token + re-check `changed`/`finished`/
   `canWash`/`side`/`flow.state`/camera/disposed + drop stale; `changed=false` then re-set re-check. 
3. **Re-ordering `wash.sweep` / `dirt.finish` / `renderer.render` / `renderer.info`.** Currently `wash.sweep`
   runs **after** read resolves and **before** `washDone`, `dirt.finish` **after** `washDone`, all **before**
   `renderer.info.reset()` + `renderer.render`. Async needs issue-after-pass / apply-before-render ordering,
   `sweep` only after revalidation, `dirt.finish` only after `washDone`, no in-flight read on `small`/`view`/
   `targetMask` when `fill`/`finish`/`reset`/`sweep`/`renderer.render` run, no read on default framebuffer, and
   must not change `renderer.info` accounting (`renderer.info.reset()` ordering, `autoReset=false`,
   wash-internal passes currently outside counted frame, `__ad.state` ~82/~71,609). 
4. **Context loss.** `createRenderer` `webglcontextlost` `preventDefault` + `onContextLost`, no
   `webglcontextrestored` app handler. Pending `readRenderTargetPixelsAsync` must settle; three has no
   `_isContextLost` guard / null-framebuffer silent skip; render targets re-created; need `onContextLost` +
   `webglcontextrestored`, invalidate `readGeneration`, clear `readInFlight`, reset `changed`/`value`, `needsRead`,
   block reads while lost, `WAIT_FAILED` reject → sync fallback. 
5. **Contract changes.** `SurfaceDirt.measure → Promise<number>`, `ViewWash.measure → Promise<number>`,
   `readScore → Promise<number>`, app `frame` async/fire-and-forget + token, `onProgress` ordering,
   `__ad.score`/`paintView`, `paintView`, tests; public contracts documented stable. 
6. **Benefit near zero.** Tiny reads — 64² 16 KiB + 144² 81 KiB RGBA8 (and 1×1), **330 ms** cadence + on-demand;
   scene ~82 draw calls / ~71,609 tri, pixelRatio 1 on DPR=1; no added-jank evidence; sync `readPixels` stall
   on these sizes is small; no async measurement taken because conditions above already force "stop and
   document." T4.4 explicitly says stop when FSM complicated / jank / progress changed.

### Concrete guarded design sketch (NOT applied; contract changes listed for a future spike)

```ts
// proposed contract (future; sync measure()/readScore() KEPT as fallback)
interface SurfaceDirt { measure(): number; measureAsync(): Promise<number>; /* …rest unchanged */ }
// view-wash: measure(camera): number; measureAsync(camera): Promise<number>; sweep(camera): void;
async function readScoreAsync(): Promise<number>; // readScore(): number stays

// per call site, shared helpers
let readInFlight: Promise<unknown> | null = null; // serialization: NO concurrent reads
let readGeneration = 0;                           // stale-result invalidation
let contextLost = false; let disposed = false;
const READ_MS = 330;                              // unchanged cadence
const ENOUGH = 0.9;                               // unchanged; surface-dirt 0.96 unchanged

rendererHandle.onContextLost(() => { contextLost = true; readGeneration++; readInFlight = null; needsRead = true; });
canvas.addEventListener("webglcontextrestored", () => { contextLost = false; needsRead = true; });

// app dispose(): disposed = true; readGeneration++; readInFlight = null;

async function readPixelsGuarded(target: WebGLRenderTarget, w: number, h: number, out: Uint8Array): Promise<Uint8Array | null> {
  if (contextLost || disposed) return null;
  try { await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, out); return out; }
  catch { /* fall back to sync */ }
  try { renderer.readRenderTargetPixels(target, 0, 0, w, h, out); return out; } catch { return null; }
}

async function readScoreAsync(): Promise<number> {
  if (!canWash() || contextLost || disposed) return lastScore;
  if (readInFlight) return lastScore;                       // drop this tick; do not queue concurrent reads
  const gen = ++readGeneration;
  const sideAtIssue = side; const stateAtIssue = flow.state; const cameraSnap = camera.clone();
  const scratch = new Uint8Array(144 * 144 * 4);            // separate async scratch; don't reuse sync `rgba`/`bytes`
  const p = (async () => wash.measureAsync(cameraSnap))();  // issues capture + guarded readPixelsGuarded internally
  readInFlight = p;
  try { var score = await p; } finally { if (readInFlight === p) readInFlight = null; }
  // revalidate AFTER await; drop stale; re-arm instead of applying
  if (gen !== readGeneration || contextLost || disposed || !canWash()) return lastScore;
  if (side !== sideAtIssue || flow.state !== stateAtIssue) return lastScore;
  if (editedSinceIssue || changedSinceIssue || cameraMovedSince(cameraSnap)) { needsRead = true; return lastScore; }
  // unchanged scoring + ordering, applied once, before renderer.info.reset():
  lastScore = score;
  if (score >= ENOUGH) {
    finishStroke(); queue = [];
    wash.sweep(cameraSnap);                                 // sweep AFTER revalidation, BEFORE dispatch
    if (sideAtIssue === 0) { /* half */ setProgress(50); /* … */ }
    else { /* washDone */ dirt.finish(); setProgress(100); /* … */ } // dirt.finish AFTER dispatch; no in-flight read
  } else { /* setProgress unchanged */ }
  return lastScore;
}
```

Ordering rules for a future spike (keep `renderer.info` + FSM unchanged):
- Issue read **after** this frame's `dirt.dab` + wash-internal passes, **before** `renderer.render(scene, camera)`;
  apply results at start of next frame **before** `renderer.info.reset()`. Keep wash-internal passes outside the
  counted frame. `sweep` after read resolves; `dirt.finish` after `washDone`; `sweep` before dispatch.
- `finally` clear `readInFlight`; `readGeneration` invalidate on `dab`, `fill`/`reset`, `finish`, `sweep`,
  `resize`, camera change, FSM transition, context loss, `dispose`. Re-check `changed`; re-arm `needsRead`
  instead of applying stale score. `edited`/`lastRead`/`needsRead` re-checked. `finishStroke`/`needsRead`
  semantics preserved. `measured wash progress unchanged` vs sync at same inputs.
- Sync `readRenderTargetPixels` fallback on any rejection/null-framebuffer; never proceed on `null`.
- Fresh per-call async scratch or a second `bytesAsync`/`rgbaAsync`; never share in-flight + sync scratch.

### Stop conditions (keep sync; do not merge async)

Stop if any of: measured wash progress differs from sync at identical inputs; `setProgress`/`half`/`washDone`/
`dirt.finish`/`wash.sweep`/`baseline`/`ENOUGH`/0.96/330 ms ordering changes; `surface-dirt.measure` `changed`/
`finished`/`value`/`onProgress` semantics change; FSM noticeably complicated (T4.4 wording); cannot guarantee
no concurrent reads; stale results can't be dropped; no sync fallback; context-loss not robust (pending reads,
`webglcontextlost`/`webglcontextrestored`, reset, `onContextLost`); `renderer.info` counts / `renderer.render`
vs `renderer.info.reset()` ordering change; contract changes beyond `measure`/`measureAsync` + `readScore`;
added jank / no measured benefit; WebGL1; non-RGBA / non-UnsignedByte / reading `targetMask`(`RedFormat`) /
`view.depthTexture`; `WAIT_FAILED`/null-framebuffer unhandled; `dispose` during in-flight read. (T4.4 acceptance
also lists typecheck/test/lint/build; nothing to verify here since no source changes.)

### Re-evaluate after GLB / scene optimization

Re-run this spike **after** Stage 4 scene/asset optimization — T4.1 optimized GLB ≤800 KB + `KHR_mesh_quantization`
(`docs/stage-4-assets.md`), T4.2 validation, T4.5 verification — and once draw-call/triangle counts drop
(plan §5 ≤60 / ≤50k targets; currently ~82 / ~71,609). Re-measure **sync readback stall** vs `readRenderTargetPixelsAsync`
on real targets: iPhone SE/11/14, Pixel 4a/6a, Samsung mid, low-end Android; Google/Meta/TikTok/Unity/AppLovin
WebViews (plan §7); capture `renderer.info`, `__ad.state`, frame time, jank, `WAIT_FAILED`, context-loss. Only
adopt async if progress/FSM/ordering/`renderer.info` unchanged **and** measured win. Until then: sync, 330 ms.
