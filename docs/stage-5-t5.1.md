# Stage 5 — T5.1: Embedded runtime assets + build defines

Commit: `feat(build): support embedded car and atlas assets`.

## `__AD_PACKAGE__` build define

Global compile-time constant `__AD_PACKAGE__: "single" | "zip" | "dev"`
(`src/vite-env.d.ts`), injected by `vite.config.js` (`define`):

- `vite dev` / `vite preview` (`command === "serve"`) → `"dev"`
- `vite build` → `process.env.AD_PACKAGE ?? "zip"`

| `AD_PACKAGE` env | value |
| --- | --- |
| `single` | `"single"` — self-contained single HTML (Meta / Unity / AppLovin) |
| `zip` (or unset) | `"zip"` — ZIP package with external assets (Google / TikTok / preview) |
| `dev` | `"dev"` |

Normal `npm run build` (no `AD_PACKAGE`) stays `"zip"` and keeps working with external assets;
`npm run assets:*` output under `public/` is copied to `dist/`. A single-file package is produced by
`AD_PACKAGE=single vite build` + inlining (Stage 5 T5.2); the app works with zero network requests
when `#ad-car-data` + `#ad-atlas-data` are embedded.

## Embedded assets

### Car (`src/core/assets.ts`, unchanged contract)

- `#ad-car-data` — base64 **GLB** inside any element; preferred over network. `#ad-car-data` is kept.
- Network `fetch` fallback (`models/coupe-game.glb`, `../models/coupe-game.glb`) **only** compiled when
  `import.meta.env.DEV || __AD_PACKAGE__ === "zip"`; tree-shaken out of `single`. `GLTFLoader.parseAsync`
  always receives an in-memory `ArrayBuffer`; in-GLB textures are embedded.

### Wash atlas (`src/stages/wash/atlas.ts`, `loadAtlasCoverage`)

Order:

1. **`#ad-atlas-data`** — base64 coverage image in any element; builds a `data:` URI and loads via
   `TextureLoader`. `data-mime` attribute selects image type; **default `image/png`**;
   `data-mime="image/webp"` supported. Base64 whitespace tolerated. `loadAtlasCoverage()` checks this
   first.
2. **PNG/WebP URL fallback** — `models/coupe-atlas.png`, `models/coupe-atlas.webp`
   (+ `../models/...`); PNG first; **only** compiled when
   `import.meta.env.DEV || __AD_PACKAGE__ === "zip"`; removed from `single`. Dev loads PNG; ZIP keeps
   PNG (and WebP).

Texture settings identical for both paths: `flipY = false`, `colorSpace = NoColorSpace`,
`minFilter = magFilter = NearestFilter`, `generateMipmaps = false`. Packed16 area weights in **R/G**
are raw data (`unpack16` in `surface-dirt.ts`); `flipY=false` preserves top-left texel origin to match
offline bake row order; `NoColorSpace` prevents sRGB conversion; nearest + no mipmaps prevent weight
bleeding. **Coverage semantics are unchanged.**

## Lossless WebP coverage (`scripts/bake-atlas.py`)

`python scripts/bake-atlas.py` (`npm run assets:atlas`) writes, deterministically:

- `public/models/coupe-atlas.png` (RGBA, `optimize=True`)
- `public/models/coupe-atlas.webp` — **lossless** Pillow WebP (`lossless=True`, `exact=True`,
  `method=6`); **pixel-identical RGBA** to the PNG; verified in-script (re-read + compare) and by
  `tests/unit/atlas-webp.test.ts` (sharp/libwebp). **~37.6 KB** vs ~80.7 KB PNG.
- `public/models/coupe-atlas.json`

See `docs/stage-3.5-atlas.md`. `public/models/coupe-game.glb` is never modified. The script supports
`KHR_mesh_quantization` normalized-integer `POSITION`/`TEXCOORD_1` (Stage-4 GLB).

### WebP ↔ coverage semantics (hard-stop check)

Lossless WebP is verified **not** to alter coverage: identical width/height/channels, identical bytes.
Claimed texels `alpha=255`, packed16 `R=high,G=low`, empty texels `0,0,0,0`. Browser decode of
lossless WebP == lossless PNG. No coverage semantic change; no runtime rasterization reintroduced.

## Single-file no-fetch build check

`npm run check:single-no-fetch` (`scripts/check-single-no-fetch.mjs`):

- builds `AD_PACKAGE=single vite build` to a temp dir,
- scans emitted JS and **fails (exit 1)** if an app-level network call survives:
  `globalThis.fetch`, app-level asset URL fallbacks (`models/coupe-game.glb`, `coupe-atlas.png`,
  `coupe-atlas.webp`, `coupe-atlas.json`, `../models/...`), or an emitted app network chunk.

**Not a blanket `fetch` grep.** three.js ships internal bare `fetch(` in `FileLoader`,
`ImageBitmapLoader` and the module-preload polyfill (here: 4 occurrences in a `single` build, one inside a message string).
In `single`, every asset is embedded (`#ad-car-data`, `#ad-atlas-data`, in-GLB textures via blob
URLs / `data:` URIs), so **no network request is issued**. App-level network fallback uses
`globalThis.fetch` so it is independently verifiable; full runtime network audit is Stage 5 T5.3
(`no requests after load`). (Matches `task.md` note: audit runtime network + external URLs, not
blanket `fetch`.)

## Verification

`python scripts/bake-atlas.py`, `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build`,
`npm run check:single-no-fetch` — see commit. Dev (`npm run dev`, `__AD_PACKAGE__="dev"`) loads PNG;
`npm run build` (`__AD_PACKAGE__="zip"`) keeps external assets + network fallback.
