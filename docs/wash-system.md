# Wash system

Current modules (all in `src/`):

| File | Responsibility |
| --- | --- |
| `stages/wash/atlas.ts` | Builds a padded, independent-chart UV atlas + surface-area coverage map |
| `stages/wash/surface-dirt.ts` | 512² GPU mask, brush painting, coverage reduction, PBR patch |
| `stages/wash/view-wash.ts` | Measures visible body pixels from the current camera; sweeps visible mask at 50% |
| `stages/wash/washer.ts` | 3D pressure-washer prop, nozzle anchor, water beads |
| `stages/wash/wash-fx.ts` | SVG jet, spray particles, sparkle celebration |
| `ui/wash-meter.ts` | Glass water-ring progress UI |

## Asset pipeline

- Source model: `art/source/coupe.glb` (not shipped).
- Runtime model: `public/models/coupe-game.glb` (1.5 MB before Stage 4 optimization).
- Builder: `python scripts/prepare-coupe.py` from the project root. It splits the source into
  `body`, four tires and four rims, creates `TEXCOORD_1` (`uv1`) for the wash atlas, resizes embedded
  maps, and writes the runtime GLB. Source assets are never modified.

## Runtime contract

```ts
const textures = makeDirtTextures();
const dirt = createSurfaceDirt({ renderer, mesh: body, uvChannel: "uv1", atlasPad: 1.4, allowSubtexel: true, ...textures });
const wash = createViewWash(renderer, body, car, dirt);
// pointer drag: raycast body -> body.worldToLocal(hit) -> dirt.dab(points, 0.57, 0.69)
// every ~330 ms: wash.measure(camera); at >= 0.9 wash.sweep(camera)
```

Constraints:

- One static `Mesh` with a single `MeshStandardMaterial`/`MeshPhysicalMaterial`, no existing
  `onBeforeCompile`, no skinning, morphing or instancing.
- UV islands must be unique and padded; overlapping or sub-texel islands are rejected.
- Brush coordinates are mesh-local; radius is local-space.
- The mask is an R8 texture without mipmaps; the PBR shader reads local position, normal and `uv1`.
- The progress reduction is a GPU pass to a 64×64 RGBA8 target; the readback is synchronous today
  (Stage 4 checks async readback / lower frequency).
- `dispose()` restores the original material and deletes the temporary `dirtAtlasUV` attribute.
