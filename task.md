# Stage 9 / T9.0 — Mobile performance and garage framing

Active stage: **9 of 9**  
Plan: `plan.md` §3.8  
Previous: Stage 8 (`c6658f0`, `6621958`)  
Subagent model: **`opencode/seaglass-alpha-free`** (free-limit unavailable; direct user performance request)  
Rule: **one task item = one commit**.

## Reported problems

- Mobile frame profile showed an 883 ms frame, 347 ms scripting, repeated `raycast`/`readPixels`
  work, and first-audio/first-effect hitches.
- In portrait the camera rose above the garage roof/lamp height, so roof/lamps covered the car.

## Checklist

- [x] **T9.0 — Mobile performance pass**
  - Wash mask `512 -> 256`.
  - Touch quality ladder `1.2/1/0.85/0.7`, max DPR `1.2`; desktop ladder unchanged.
  - Quality timing `warmup 400 ms`, `window 700 ms`, `poor 20 ms`, `stepUp 8`.
  - Disable antialias on touch contexts (weak path reaches 0.7); the weak-tier 30 fps cap was removed
    after profiling showed it lowered measured FPS.
  - Jet/spray/flow moved to WebGL; the `.jet` DOM was removed.
  - `CameraDirector` ignores unchanged aspect so quality changes do not nudge the camera.
  - Async wash readback with sync fallback; 330 ms cadence unchanged.
  - Batched stroke raycasts (24/frame, queue cap 96, endpoint preserved).
  - Remove per-frame allocations: event payloads only when listened, reusable flow tick, reusable
    spray direction.
  - `matrixAutoUpdate=false` for merged garage/washer static meshes; glow pools static.
  - Spray pool `84 -> 48`, density `7 -> 5`; smoke `92 -> 64`.
  - Pre-render the 12 game presets at 48 kHz during loading; `AudioBuffer` creation reuses samples.
  - Compile washer/dirt/view shaders and allocate offscreen targets during loading.
  - Clamp portrait camera elevation below the garage roof (arm Y max 4.2).
  - Tests: portrait camera stays below the roof; `EventBus.has`.
  - Commit: `perf: reduce mobile stalls and fix portrait framing`

## Verification

```text
check:all        PASS  16 files / 97 tests, lint, build:all, audit 4/4
build            Meta 1,801,653 B; Google/TikTok ZIPs ~946,450/946,567 B
test:e2e         PASS  1 test, ~30 s local (snake/early-exit; CI slower)
perf probe       input dispatch 2.5–3.2 ms for 400 moves; no gameplay long tasks;
                 max boot long task 165 ms (was 507–883 ms)
portrait shot    car + garage visible; roof/lamps no longer cover the view
```

## Notes / limits

- MSAA cannot be toggled per quality level in WebGL; touch contexts start without antialias, which
  covers the weak 0.7 tier while desktop keeps MSAA.
- Async readback falls back to sync if a WebView lacks `readRenderTargetPixelsAsync`.
- Picking uses a coarse convex hull; exact triangle hits are unnecessary for dirt coverage.
- CSS jet/shine use plain transparency and glints have no drop-shadow; less compositing.
- Touch lighting uses key + hemisphere + env; rim and garage PointLights are skipped.
- Garage work lamps + cyan rim are baked into merged vertex colors with height/normal AO; the
  runtime garage PointLights/rim are gone on all profiles. Env map is the 64 px cube itself
  (`envMap: [64,64]` at runtime), not PMREM output.
- Window/quality resizes are applied before the draw; screencast probe found no dark frame.
- `rayHit` uses viewport dimensions directly; no per-point `getBoundingClientRect` layout.
- HUD root is a `<div>`; `<main>` exists only for the finale end-card/CTA. Meter artwork is a
  one-time SVG snapshot background; only the progress arc is Canvas2D, `%` updates ≤10 Hz, no
  per-frame DOM writes. HUD panels use `contain: layout style`.
- Jet/spray/flow are WebGL ribbons; `CameraDirector.setViewport` is a no-op for unchanged aspect.
- Lowest tier no longer caps FPS at 30; the resolution ladder is the only weak-tier knob.
- Touch wash scoring uses a 96² view target (desktop 144²); async readback copy is 2.25× smaller.
- Baked lighting/AO, tune-part prebuild and render-on-demand remain optional follow-ups.
