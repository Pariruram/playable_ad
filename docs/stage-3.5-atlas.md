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
   `POSITION` (float32), `TEXCOORD_1` / `uv1` (float32) and indices (uint16 or uint32).
2. Applies the exact hood/fender damage from `src/entities/car.ts` to body positions, storing the
   result as float32 exactly as `createHero` does, before computing surface areas.
3. Rasterizes 512×512 RGBA coverage with the same semantics as
   `buildAtlas(geometry, "uv1", 512, 1.4, true)` in `src/stages/wash/atlas.ts`: texel-center edge
   tests with `±1e-7` tolerances, strict/non-strict claims with steal-and-decrement, `face.pixels`,
   `maxDensity = max(area / pixels)` and packed16 weights using JS `Math.round` (`floor(x + 0.5)`),
   high byte in R and low byte in G.
4. Writes `public/models/coupe-atlas.png` (RGBA, Pillow `optimize=True`) and
   `public/models/coupe-atlas.json`. Unwrap and seams are intentionally not baked.

## Measurements

| Metric | Value |
| --- | --- |
| PNG | `public/models/coupe-atlas.png`, 512×512 RGBA, **80,682 B** |
| JSON | `public/models/coupe-atlas.json`, **249 B** |
| `size` / `pad` / `uvChannel` | `512` / `1.4` / `"uv1"` |
| `triangles` | **7,646** |
| `occupied` | **79,766** texels |
| `maxDensity` | **0.004909878763373775** |
| `damaged` | `true` |
| `sourceSha256` | `94652c9c004ae84ec02efd1a88543af5dfc59afb1dbe59e1d911283e3ceb85a1` |
| PNG SHA-256 | `650d886663911af3b3c602c815467e2947c7d73e25b9cb23c31173bb0fb8bfc3` |
| JSON SHA-256 | `ac9c1ec642a0d59d513293132c56e9761098dd7b7b06e76de89bf79584c14714` |

Running the script twice produced identical PNG and JSON hashes (deterministic).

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
