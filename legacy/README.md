# Legacy archive

This folder is **not part of the playable ad build**.

- `legacy/core/` — the Meshy web-game runtime (three.js WebGPU runtime, tuning, inspector, saves,
  input, audio, dev bridge). It was used by the old root prototype and is kept only for reference.
- `legacy/prototype/` — the old procedural-car prototype (`game.js`, `car.js`, `hud.css`). The
  playable ad now lives in `src/`.

The active build is defined by `index.html` → `src/main.ts` and `vite.config.js`. Nothing under
`legacy/` is imported by `src/`, and `legacy/` is ignored by ESLint/Prettier. Do not resurrect these
files without first reading `plan.md`.

Historical context: baseline commit `7c56415`, tag `baseline`.
