# Stage 1 verification — dead stack cleanup

Date: 2026-12-02  
Baseline: `7c56415` (`baseline`)  
Stage 1 commits:

- `48210e2` refactor: remove phaser runtime and dependency
- `08d6c89` chore: drop unused colyseus dependencies
- `bb31ebc` chore(assets): move source model out of public

## Dependency tree

```text
web-game@ C:\Users\pashk\Documents\Meshy\Projects\project_b806190d-ce66-4178-a5e2-9af6e43faeaa\car-tuning
+-- @dimforge/rapier3d-compat@0.21.0
+-- three@0.187.0
`-- vite@8.3.6
```

No `phaser`, no `@colyseus/*`. `@dimforge/rapier3d-compat` stays until `core/` is archived in Stage 2,
because `core/physics.js` still imports it.

## Phaser references

```text
Get-ChildItem -Recurse -File -Include *.js,*.ts,*.html,*.json,*.md |
  Where-Object { $_.FullName -notmatch '\\node_modules\\|\\.git\\|\\.versions\\' -and
                 $_.Name -notin @('plan.md','task.md') } |
  Select-String -Pattern 'phaser|Phaser'
```

Result: **no matches** outside `plan.md` / `task.md` (historical planning docs).

## Build

```text
> build
> vite build

transforming...
✓ 61 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                     2.14 kB │ gzip:   1.16 kB
dist/assets/index-BcPmRuue.css                      3.25 kB │ gzip:   1.37 kB
dist/assets/meshopt_decoder.module-DXTYc6wn.js     26.48 kB │ gzip:   7.26 kB
dist/assets/index-DibOuK0e.js                   1,080.45 kB │ gzip: 308.80 kB
✓ built in 234ms
```

The build is the current root prototype (WebGPU + core). It proves the Phaser/Colyseus removal did not
break the existing app. The production playable build is introduced in Stage 2/5.

## Files changed since baseline

```text
R100 public/models/coupe.glb          -> art/source/coupe.glb
R100 public/models/coupe.quad.json    -> art/source/coupe.quad.json
D    core/phaser/data-images.js
D    core/phaser/runtime.js
M    core/picture.js
M    core/tools.js
M    dirt/prepare-coupe.py
M    index.html
M    package-lock.json
M    package.json
A    plan.md
A    task.md
```

`public/models/` now contains only the runtime model:

```text
coupe-game.glb  1,517,776 bytes
```

`npm run build` copies that runtime model to `dist/models/coupe-game.glb` and does not copy the 7.3 MB
source model.
