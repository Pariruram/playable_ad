# Stage 8 / T8.1 — Extract wash shader sources

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.0 (`c85ceb8`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

All shader strings live in exactly two files:
`src/stages/wash/surface-dirt.ts` and `src/stages/wash/view-wash.ts`.
No `.glsl` files, no `?raw`, no `ShaderChunk` mutation today.

Target directory: `src/stages/wash/shaders/`.

## Checklist

- [x] **T8.1 — Shader extraction**
  - Create:
    - `pack.glsl`
    - `screen.vert.glsl` (shared fullscreen vertex for reduce/probe; avoids duplicating `SCREEN_VERTEX`)
    - `brush.vert.glsl`, `brush.frag.glsl`
    - `reduce.frag.glsl`, `probe.frag.glsl`
    - `encode.vert.glsl`, `encode.frag.glsl`
    - `auto.vert.glsl`, `auto.frag.glsl`
    - `dirt/vertex_prefix.glsl`, `dirt/begin_vertex.glsl`, `dirt/fragment_prefix.glsl`
    - `dirt/color_fragment.glsl`, `dirt/roughness_fragment.glsl`, `dirt/metalness_fragment.glsl`,
      `dirt/clearcoat_fragment.glsl`
  - Import all with `?raw`; remove `SCREEN_VERTEX` and `PACK_16` string constants.
  - Replace `${BATCH}`, `${factor}`, `${size}`, `${n}` with `ShaderMaterial.defines`:
    - brush: `BATCH: 16`
    - reduce: `FACTOR: size / SMALL`, `SIZE: size`
    - auto: `N: 144`
  - `pack16/unpack16` exist only in `pack.glsl`; `reduce.frag` gets it by string concatenation
    `packSource + reduceFrag` (no `ShaderChunk` global mutation) or a documented equivalent.
  - `dirtAtlasUV` is a literal attribute name in GLSL; keep TS `uvName` for setAttribute/restore.
  - Keep `.replace` search keys (`#include <color_fragment>`, etc.) in TS; patch bodies in `.glsl`.
  - Preserve order/whitespace semantics:
    `begin_vertex` → `color_fragment` → `roughnessmap_fragment` → `metalnessmap_fragment` →
    `lights_physical_fragment`; re-insert the `#include` line in each patch.
  - Keep `material.customProgramCacheKey = "surface-dirt-webgl-v1"`.
  - No new dependencies; no changes to `src/audio`, stages, assets, package.
  - No multiline GLSL strings left in TS.
  - Acceptance: `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build`,
    `npm run test:e2e`; no shader compile errors; wash visuals/measure/sample identical;
    size delta ≤5 KB.
  - Commit: `refactor(wash): extract shader sources`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- `?raw` typed by `vite/client`; `.glsl` files must use LF.
- Do not use `#include <pack>` unless `ShaderChunk.pack` is registered; string concatenation is safer.
- `FACTOR` is `size / SMALL` (8), `SIZE` 512; `N` 144.
- Do not change uniforms/blending/render targets or the PBR patch semantics.
- If byte-level visual/numeric equivalence cannot be shown, stop and report exact diff.
