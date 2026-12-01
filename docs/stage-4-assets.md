# Stage 4 — runtime asset optimization (T4.1)

## Command

```bash
npm run assets:optimize          # node scripts/optimize-model.mjs
node scripts/optimize-model.mjs --check   # verify only, no write
```

The script reads and writes `public/models/coupe-game.glb`. It is idempotent: a
second run skips textures already at their target size and produces the same
701,908 bytes. `art/source/coupe.glb` and `scripts/prepare-coupe.py` are not
touched; they remain the source-model pipeline.

## Size

| | Before | After |
| --- | --- | --- |
| `public/models/coupe-game.glb` | 1,517,776 B (1,481.8 KiB) | **701,908 B (685.5 KiB)** |
| BIN chunk | 1,508,676 B | 693,616 B |
| JSON chunk | 9,072 B | 8,264 B |

Reduction: 815,868 B (**53.8 %**). Budget: 800 KiB = 819,200 B; headroom
117,292 B.

## Textures (all embedded, no URI)

| Slot | Before | After |
| --- | --- | --- |
| `baseColorTexture` | JPEG 1280×1280, 400,770 B | JPEG 1024×1024, **190,652 B** |
| `metallicRoughnessTexture` | JPEG 768×768, 148,021 B | JPEG 512×512, **66,431 B** |
| `normalTexture` | PNG 768×768, 434,381 B | JPEG 512×512 (q92, 4:4:4), **39,369 B** |

Total image bytes: 983,172 B → 296,452 B. Geometry/indices: ~525,504 B →
~397,164 B (NORMAL 10-bit / TEXCOORD 12-bit quantization; POSITION kept at
float32).

POSITION is deliberately **not** quantized: `KHR_mesh_quantization` POSITION
requires a corrective node matrix, which `src/entities/car.ts` drops when it
re-parents wheel meshes and edits body vertices in place. Quantizing NORMAL and
TEXCOORD needs no node transform, is decoded natively by `GLTFLoader`, and
still reaches the budget. No Meshopt decoder was added (it would add JS for no
size benefit).

## Verification evidence

Command output of `npm run assets:optimize`:

```text
verified: 9 nodes, uv1 7936 verts, 1 material, 3 embedded textures
result: 1517776 B -> 701908 B (53.8% smaller)
```

The script's `verify()` parses the written GLB and asserts:

- exactly nine named nodes, unchanged: `body`, `tire_front_l`, `rim_front_l`,
  `tire_rear_l`, `rim_rear_l`, `tire_front_r`, `rim_front_r`, `tire_rear_r`,
  `rim_rear_r`; no node matrix/translation/scale was introduced.
- every `tire_*` node keeps numeric `extras.center[3]`, `extras.radius` and
  `extras.outerX`, e.g. `tire_front_l` = center
  `[-0.8916420340538025, 0.44135427474975586, -1.0871795415878296]`, radius
  `0.4368828173092445`, outerX `-1.1139942207166327`.
- body primitive keeps `TEXCOORD_1` with 7,936 vertices, matching its 7,936
  POSITION vertices (stored as normalized `Uint16` via
  `KHR_mesh_quantization`).
- one material, three `image/jpeg` images with `bufferView` and no `uri`; the
  single buffer has no `uri`.
- `extensionsUsed` / `extensionsRequired` = `["KHR_mesh_quantization"]`.

`GLTFLoader` smoke check (`GLTFLoader.parseAsync` on the optimized GLB, with
stubbed image decoding for Node) loaded all nine names; `body.geometry` exposes
`position`, `normal`, `uv`, `uv1`; `tire_front_l.userData` exposes `center`,
`radius`, `outerX`. Body vertex 0 position is bit-identical to the unoptimized
GLB (`0.9352210164070129`); `uv1` x changes only by 12-bit quantization
(`0.029589833691716194` → `0.02954146639200427`).

## Pipeline details

`scripts/optimize-model.mjs` uses `@gltf-transform/core` (`NodeIO`),
`@gltf-transform/functions` (`textureCompress`, `prune`, `dedup`, `quantize`),
`@gltf-transform/extensions` (`KHRMeshQuantization`) and `sharp`. Prune keeps
attributes, extras and leaves so `uv1`, node names and wheel metadata survive;
dedup keeps unique names. Optional `--input` / `--output` flags allow producing
the file elsewhere.
