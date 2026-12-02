#!/usr/bin/env node
/**
 * T5.1 build check: the single-file (`__AD_PACKAGE__ === "single"`) branch must
 * contain no app-level network fetch calls.
 *
 * Builds with `AD_PACKAGE=single` into a temp dir and inspects the emitted JS:
 *
 *  - no app-level `globalThis.fetch` call site survives (our network fallback
 *    in src/core/assets.ts uses `globalThis.fetch` and must be tree-shaken);
 *  - no app-level asset URL fallback survives (`models/coupe-game.glb`,
 *    `coupe-atlas.png`, `coupe-atlas.webp`, `../models/...`);
 *  - no emitted chunk named `network-assets`.
 *
 * NOTE (see task.md T5.3): three.js ships internal bare `fetch(` calls in
 * FileLoader / ImageBitmapLoader / the module-preload polyfill. Those are not
 * app-level network code; in single-file builds every asset is embedded
 * (`#ad-car-data`, `#ad-atlas-data`, in-GLB textures via blob URLs), so no
 * network request is issued. This check therefore does NOT count three's
 * internal `fetch(` occurrences; audit runtime network requests instead.
 *
 * Exit 0 = clean, 1 = app-level fetch / external asset reference found.
 */
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "vite";

// App-level marker: our network fallback calls `globalThis.fetch`; three.js does not.
const APP_FETCH_MARKER = "globalThis.fetch";
// App-level network asset URL fallbacks (must be tree-shaken in `single`).
const APP_ASSET_MARKERS = [
  "models/coupe-game.glb",
  "models/coupe-atlas.png",
  "models/coupe-atlas.webp",
  "models/coupe-atlas.json",
  "../models/coupe-game.glb",
  "../models/coupe-atlas",
];
const FETCH_CALL = /\bfetch\s*\(/g;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else {
      yield full;
    }
  }
}

async function main() {
  const outDir = await mkdtemp(path.join(tmpdir(), "ad-check-single-"));
  const problems = [];
  let scannedFiles = 0;
  let threeInternalFetchCount = 0;
  try {
    process.env.AD_PACKAGE = "single";
    await build({
      logLevel: "silent",
      build: { outDir, emptyOutDir: true },
    });

    const jsFiles = [];
    for await (const file of walk(outDir)) {
      if (file.endsWith(".js")) {
        jsFiles.push(file);
      }
    }
    if (!jsFiles.length) {
      problems.push("no JavaScript emitted");
    }

    for (const file of jsFiles) {
      const name = path.basename(file);
      if (name.startsWith("network-assets")) {
        problems.push(`emitted app network chunk: ${name}`);
      }
      const source = await readFile(file, "utf8");
      scannedFiles += 1;
      threeInternalFetchCount += (source.match(FETCH_CALL) ?? []).length;
      if (source.includes(APP_FETCH_MARKER)) {
        problems.push(`app-level ${APP_FETCH_MARKER} present in ${name}`);
      }
      for (const marker of APP_ASSET_MARKERS) {
        if (source.includes(marker)) {
          problems.push(`app-level asset fallback "${marker}" present in ${name}`);
        }
      }
    }

    // sanity: output dir must exist
    await stat(outDir);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }

  const report = {
    package: "single",
    scannedFiles,
    appLevelFetchCalls: problems.length,
    threeInternalFetchOccurrences: threeInternalFetchCount,
    problems,
  };
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");

  if (problems.length) {
    console.error(
      `\ncheck-single-no-fetch FAILED: app-level network fetch present in single-file build.`,
    );
    process.exit(1);
  }
  console.error(
    `\ncheck-single-no-fetch OK: no app-level fetch / external asset fallback in ${scannedFiles} JS file(s).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
