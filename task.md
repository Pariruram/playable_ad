# Stage 8 / T8.13 — Relative index entry path

Active stage: **8 of 8 (packaging follow-up)**  
Plan: `plan.md` §3.7  
Previous: T8.12 (`6d1b042`)  
Subagent model: **`opencode/seaglass-alpha-free`** (free-limit unavailable; user requested the fix directly)  
Rule: **one task item = one commit**.

## Problem

`index.html` referenced the entry module with an absolute path:

```html
<script type="module" src="/src/main.ts"></script>
```

When the page is served from a subdirectory (or inspected as a static file), the browser resolves
`/src/main.ts` against the origin root instead of relative to `index.html`.

## Checklist

- [x] **T8.13 — Use relative entry path**
  - Change the entry script to `./src/main.ts`.
  - Verify Vite dev serves it (`./src/main.ts` resolves to the module).
  - Verify `npm run build` still emits relative `./assets/...` references.
  - Verify `npm run build:all` + `audit:ad` still pass (single-file ad packages unaffected).
  - Run `npm run check` and `npm run test:e2e`.
  - No gameplay, asset, shader or package changes.
  - Commit: `fix(html): use relative entry script path`

## Verification

```text
dev server:  GET / returns <script type="module" src="./src/main.ts">
             GET /src/main.ts returns the transformed module
build:       dist/index.html -> ./assets/index-*.js + ./assets/index-*.css
check:all:   typecheck/test/lint/build:all/audit 4/4
test:e2e:    full flow + CTA once
```

## Notes

- Vite `base` stays `./` for production; dev keeps `/` internally but the HTML path is relative.
- The only absolute path in source HTML was the entry module; SVG fragments (`url(#water)`) are
  local fragment references, not file paths.
