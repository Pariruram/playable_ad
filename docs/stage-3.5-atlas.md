# Stage 3.5 — Offline wash atlas coverage bake (T3.5.3)

The coverage map is baked offline from the runtime GLB; runtime rasterization is unchanged in this
item (T3.5.4 will switch the loader to the baked PNG).

## Command

```bash
npm run assets:atlas          # python scripts/bake-atlas.py
```

Run from the project root. Requires Python 3.11, numpy and Pillow only; no trimesh/shapely/xatlas or
`.pydeps`, and no new package dependencies. `public/models/coupe-game.glb` is read in place and is
never modified.

## What the script does

1. Parses the GLB JSON + BIN chunks directly, locates the `body` node/mesh primitive and reads
   `POSITION`, `TEXCOORD_1` / `uv1` and indices (uint16 or uint32). Both `POSITION` and `TEXCOORD_1`
   may be raw float32 or **normalized integer** (`KHR_mesh_quantization`, e.g. normalized `uint16`
   uv1 at 12-bit precision in the Stage-4 GLB); normalized integers are decoded to float32 exactly as
   `THREE.GLTFLoader` does (uint16 → `/65535`, int16 → `/32767`, signed clamp `-1`).
2. Applies the exact hood/fender damage from `src/entities/car.ts` to body positions, storing the
   result as float32 exactly as `createHero` does, before computing surface areas.
3. Rasterizes 512×512 RGBA coverage with the same semantics as
   `buildAtlas(geometry, "uv1", 512, 1.4, true)` in `src/stages/wash/atlas.ts`: texel-center edge
   tests with `±1e-7` tolerances, strict/non-strict claims with steal-and-decrement, `face.pixels`,
   `maxDensity = max(area / pixels)` and packed16 weights using JS `Math.round` (`floor(x + 0.5)`),
   high byte in R and low byte in G.
4. Writes `public/models/coupe-atlas.png` (RGBA, Pillow `optimize=True`),
   `public/models/coupe-atlas.webp` (**lossless** WebP, `lossless=True`, `exact=True`, `method=6`;
   pixel-identical RGBA to the PNG — verified in-script by re-reading and comparing, and by
   `tests/unit/atlas-webp.test.ts` via sharp) and `public/models/coupe-atlas.json`. Unwrap and seams
   are intentionally not baked.

## Measurements

| Metric | Value |
| --- | --- |
| PNG | `public/models/coupe-atlas.png`, 512×512 RGBA, **80,682 B** (Stage-3.5 bake); see re-bake note below |
| Lossless WebP | `public/models/coupe-atlas.webp`, 512×512 RGBA, **~37.6 KB**; pixel-identical to PNG |
| JSON | `public/models/coupe-atlas.json`, **249 B** |
| `size` / `pad` / `uvChannel` | `512` / `1.4` / `"uv1"` |
| `triangles` | **7,646** (unoptimized Stage-3.5 source) |
| `occupied` | **79,766** texels (unoptimized Stage-3.5 source) |
| `maxDensity` | **0.004909878763373775** |
| `damaged` | `true` |
| `sourceSha256` | `94652c9c004ae84ec02efd1a88543af5dfc59afb1dbe59e1d911283e3ceb85a1` |
| PNG SHA-256 | `650d886663911af3b3c602c815467e2947c7d73e25b9cb23c31173bb0fb8bfc3` |
| JSON SHA-256 | `ac9c1ec642a0d59d513293132c56e9761098dd7b7b06e76de89bf79584c14714` |

Running the script twice produced identical PNG, WebP and JSON hashes (deterministic).

### Stage-4 re-bake (T5.1)

Stage 4 re-quantized the runtime GLB (`KHR_mesh_quantization`: normalized `uint16` `TEXCOORD_1` at
12-bit precision). The script was updated to decode normalized accessors, and re-running
`python scripts/bake-atlas.py` on the current **701,908 B** `public/models/coupe-game.glb` (unmodified)
regenerates, deterministically:

| Metric | Value |
| --- | --- |
| PNG | **80,868 B** |
| Lossless WebP | **37,636 B** (≈37.6 KB; PNG → WebP −53.4%) |
| JSON | **249 B** |
| `triangles` | **7,643** (3 fewer; matches runtime `createHero` + `buildAtlas`, which also yields 7,643) |
| `occupied` | **79,836** texels |
| `maxDensity` | **0.004909878763373775** (unchanged) |
| `sourceSha256` | `bc0f7a2a6996dc92830a5ef91b1a6b7c0bb97e399f2791857074d3165aa242ee` (current GLB) |
| PNG SHA-256 | `CB69D9CDE39D4E21D036A97C63641DE24B711A6F05B49719B645F218DD963201` |
| WebP SHA-256 | `89DF3B214FE03231378C2F06A98877C1B2123555E05EEF6670F3B10C87EF97AE` |
| JSON SHA-256 | `FC8B8941177204DBC27CAA1711D45F8485AFD1B5076BC1AFF9E4488E5E3E41F2` |

**Coverage semantics are unchanged**: packed16 area weight in R/G, `alpha=255` only for claimed
texels, same `maxDensity`, same damage, same rounding. Only triangle filtering reflects the Stage-4
12-bit uv1 quantization, which makes the bake match runtime `buildAtlas` *exactly*.

### Comparison with the reference analysis

| Value | Reference | Baked | Delta |
| --- | --- | --- | --- |
| triangles | 7,646 | 7,646 | 0 |
| occupied | 79,766 | 79,766 | 0 |
| maxDensity | ≈ 0.004909878763373775 | 0.004909878763373775 | 0 |
| coverage PNG | ≈ 80,679 B | 80,682 B | +3 B |

The 3-byte PNG difference is within encoder variance (Pillow 12.3.0 / zlib on this machine); the
metadata is bit-exact and the image is far below the 150 KB hard stop. No runtime change is needed
to load the PNG: it is a plain 512×512 RGBA image with packed16 area in RG and alpha 255 only for
claimed texels.

## Verification

`npm run typecheck`, `npm run test`, `npm run lint` and `npm run build` all pass; no runtime source,
camera, loop, ad code or dependencies were touched (only the `assets:atlas` script entry was added).
