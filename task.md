# Stage 8 / T8.6 — Split washer model and view

Active stage: **8 of 8**  
Plan: `plan.md` §3.7  
Previous: T8.5 (`ab44f09`)  
Subagent model: **`opencode/seaglass-alpha-free`**  
Rule: **one task item = one commit**.

## Context

`src/stages/wash/washer.ts` (466 lines) mixes model construction (laces, housing, hoses, glove, beads,
merge) with runtime view (ortho camera, scene, lights, `place`/`drip`/`hide`/`render`). Split into a
pure model builder and a view; the `Washer` API consumed by `wash-fx` stays identical.

## Checklist

- [x] **T8.6 - Split washer model and view**
  - Create `src/stages/wash/build-washer-model.ts`:
    - pure THREE construction: materials (`MeshPhysicalMaterial` clearcoat `0.23` / roughness `0.35`),
      `mesh`/`round`/`cyl`/`shape`/`tube` helpers, lance, nozzle `Group` at `y=152`, housing,
      panels, grip, trigger guard, hoses (`CatmullRomCurve3` defaults + `TubeGeometry(...,14,r,7,false)`),
      glove/fingers/cuff, 5 beads (`SphereGeometry(1,12,8)`, `#81e0ff`, opacity `0.88`);
    - `mergeStaticGunMeshes` + `attributeSignature` moved verbatim (same key, `toNonIndexed`,
      `applyMatrix4`, failure throw, dispose replaced originals/copies, materials shared);
    - returns `WasherModel { root, tilt, gun, nozzle, beads, beadGeometry, beadMaterial,
      lights, materials, geometries, dispose() }`; no `Scene`/camera/renderer/environment.
    - `dispose()` disposes merged geometries, shared materials, bead geometry/material and lights;
      never disposes external `scene.environment`.
  - Create `src/stages/wash/washer-view.ts`:
    - `createWasher(environment: Texture | null)` keeps the exact signature and `Washer` API:
      `place(w,h,x,y,angle,scale,pitch)`, `hide()`, `render(renderer)`, `drip(now,on)`, `state()`;
    - own `Scene`, `OrthographicCamera(0,1,1,0,1,2200)` at `z=900`, hemi `#f5faff/#4a546e 1.7`,
      white `#fff1d2 3.15 (-110,180,150)`, blue `#78dcff 2.15 (120,70,-100)`,
      `scene.environment` + `environmentIntensity 0.66`;
    - `place` exact math (`camera.right/top`, `root.position.set(x, h-y, 0)`,
      `rotation.z=-angle`, `scale`, `tilt.rotation.x=-pitch`, `nozzle.getWorldPosition`,
      return `[x, h-y]`);
    - `drip` exact timing/physics (`470 + rand*420`, `age 0.58`, `grow`, `radius`,
      `x-13*age`, `y-32*age-425*age²`, `z+4`, `scaleY`), 5-slot ring, `Math.random` order;
    - `hide` exact reset; `render` exact `autoClear` save/restore + `clearDepth` + `root.visible` early return;
    - `dispose()` removes root/beads/lights from the private scene and delegates to model; safe twice.
  - Update `wash-fx.ts`:
    - imports from `./washer-view`;
    - `dispose()` also calls `washer.dispose()` (keep pool disposal).
  - Delete `src/stages/wash/washer.ts`; no shim; no other importer.
  - Do not change `wash-stage.ts`, `surface-dirt.ts`, `view-wash.ts`, shaders, `wash-meter`, `hud`,
    `src/audio`, flow, camera, app.
  - Acceptance: typecheck/test/lint/build/E2E; washer silhouette, nozzle/jet attachment, hoses, glove,
    drip, idle sway and render order visually identical; no leaks; size delta reported.
    **Never remove working code/features/visuals to fit the size number.**
  - Commit: `refactor(wash): split washer model and view`

## Verification commands

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e
```

## Notes / risks

- Do not reuse `src/entities/primitives.ts` (different materials/segments changes visuals).
- `mergeStaticGunMeshes` runs once after beads; `nozzle`/`root`/`tilt`/`gun`/beads untouched.
- Beads are private-scene children, not children of `gun`.
- `scene.environment` is borrowed; never dispose it.
- `place` is called every frame; `drip` only uses current `point`.
- Do not add `renderOrder`/`depthWrite` to beads.
- `wash-fx` render order stays: main render, then `washStage.render` -> `fx.render` -> `washer.render`.
