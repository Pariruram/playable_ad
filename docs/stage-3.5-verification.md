# Stage 3.5 verification — Three.js native pass

Date: 2026-12-02  
Previous: Stage 3 complete (`86cebbe`)  
Baseline for this stage: Stage 3 final JS bundle `758.95 kB` / `202.31 kB` gzip.

Stage 3.5 commits (planning docs `8c17ef0` and `7d75360` preceded them):

- `b27231d` refactor(core): use renderer animation loop and timer
- `2213592` refactor(camera): use animation mixer and curve
- `0fab10b` build(assets): bake wash atlas coverage
- `36b2acd` refactor(wash): load baked atlas coverage

## What changed

1. **Loop → native (`b27231d`).** `src/core/loop.ts` now uses
   `renderer.setAnimationLoop(...)` and `THREE.Timer` instead of a hand-written
   `requestAnimationFrame` loop and delta math. Pause calls `setAnimationLoop(null)`;
   resume calls `timer.reset()` before restarting, so elapsed time does not jump after
   a visibility/MRAID hold. `src/ui/wash-meter.ts` no longer owns a second rAF; its
   progress tween is driven from the shared app tick. `rg "requestAnimationFrame" src`
   is empty.
2. **Camera → `AnimationMixer` + curve (`2213592`).** Scripted intro/turn/tune/launch
   poses are `AnimationClip`s with `VectorKeyframeTrack(".position")` and
   `QuaternionKeyframeTrack(".quaternion")`, played by `AnimationMixer(camera)` with
   `LoopOnce`, `clampWhenFinished` and cross-fades. The idle orbit uses
   `CatmullRomCurve3.getPointAt(...)`; `reduced-motion` still snaps to poses; `finale`
   keeps direct camera control. The custom `Tween` class is gone (no `Tween` in `src/core`).
3. **Coverage → offline bake + runtime loader (`0fab10b`, `36b2acd`).**
   `scripts/bake-atlas.py` reads `public/models/coupe-game.glb` directly, applies the
   same hood/fender damage as `src/entities/car.ts`, and writes the baked 512² RGBA
   coverage PNG + JSON. `src/stages/wash/atlas.ts` now loads that PNG with
   `TextureLoader` (`flipY = false`, `NoColorSpace`, `NearestFilter`, no mipmaps) and
   keeps only the padded unwrap generation from `uv1`. The runtime coverage
   rasterization/claims block and the unused `seams` output were removed;
   `createSurfaceDirt`, `surface-dirt.ts` and `view-wash.ts` contracts are unchanged.

Full detail on the bake (script inputs, determinism, comparison against the previous
runtime atlas) is in `docs/stage-3.5-atlas.md`.

## Bundle size

Measured with `npm run build` after each implementation commit (minified JS / gzip):

| Point | Commit | JS | gzip |
| --- | --- | --- | --- |
| Before Stage 3.5 (Stage 3 final) | `ed953eb` | 758.95 kB | 202.31 kB |
| After native loop + Timer | `b27231d` | 760.17 kB | 202.67 kB |
| After camera mixer + curve | `2213592` | 775.82 kB | 207.13 kB |
| After baked atlas + loader | `36b2acd` | 774.91 kB | 206.65 kB |

Net Stage 3.5 delta: **+15.96 kB JS / +4.34 kB gzip**. The increase is
`AnimationMixer`/keyframe-track code plus the atlas loader; there is no runtime rAF
loop and no runtime coverage rasterizer. Swapping the rasterizer for the baked PNG
saved 0.91 kB JS / 0.48 kB gzip relative to the camera commit.

## Baked atlas metadata

`public/models/coupe-atlas.png` — 80,682 B, 512×512 RGBA, packed16 area in RG.  
`public/models/coupe-atlas.json` — 249 B:

| Key | Value |
| --- | --- |
| `size` / `pad` / `uvChannel` | `512` / `1.4` / `"uv1"` |
| `triangles` | 7,646 |
| `occupied` | 79,766 texels |
| `maxDensity` | 0.004909878763373775 |
| `damaged` | `true` |
| `sourceSha256` | `94652c9c004ae84ec02efd1a88543af5dfc59afb1dbe59e1d911283e3ceb85a1` |

Coverage is byte-identical to the old runtime coverage (PNG size differs by +3 B from
the earlier 80,679 B reference due to encoder variance; metadata matches bit-exactly).
Unwrap is **not** baked: 458,760 B raw / 306,032 B zlib / 171,953 B quantized would
push the single HTML to ~1.85 MB before JS, so runtime unwrap generation stays.

## Checks

- `npm run check` — green: **4 test files / 8 tests** (lint + typecheck + unit + build + audit).
- `npm run build` — green; final JS 774.91 kB / 206.65 kB gzip.
- `rg "requestAnimationFrame" src` — no matches; no `Tween` class in `src/core`; no
  coverage rasterization loop remains in `src/stages/wash/atlas.ts`.

## Dev smoke (Chromium, preview adapter)

Full flow after all four commits:

1. Idle → first tap → **front** (score ~0.9979).
2. Turn → **back** (score ~0.9226).
3. Tune 50 → 100 → launch → CTA.
4. `coupe-atlas.png` requested **once**, HTTP 200; no failed atlas request and no
   console errors.

No formal startup timing number was captured in this stage; the atlas is a single
small request from the same origin and is loaded before the wash stage becomes
interactive.

## Known gaps / deliberately kept

- **Stage 4 must still shrink the GLB.** `public/models/coupe-game.glb` is still
  ~1.5 MB and the Meta single HTML ≤1.8 MB budget is not met yet. JS is ~775 kB,
  above the 600 kB target; GLB optimization and packaging are Stage 4/5 work.
- **`CTA_URL` is TBD** (user decision). Preview CTA is a no-op without it; release
  MRAID builds must fail when it is missing (Stage 5).
- **Intentionally not replaced:** SVG wash jet (`wash-fx.ts`), HUD/loader styles,
  FSM and ad adapters, audio synth/gating. three.js has no native equivalents for
  these; `surface-dirt.ts` uses `ShaderMaterial`/`onBeforeCompile`, `view-wash.ts`
  already uses `WebGLRenderTarget` + `readRenderTargetPixels`, and
  `washer.ts`/`garage.ts`/`night-road.ts` are procedural art built from three.js
  primitives. No visual redesign was attempted.
- No E2E test yet (Stage 6); the smoke above is manual.
