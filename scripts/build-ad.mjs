#!/usr/bin/env node
/**
 * T5.2 — `scripts/build-ad.mjs`
 *
 * Builds the playable with Vite into a temp dir, then emits a single self-contained
 * HTML (inline JS/CSS, `modulepreload` removed, `</script` escaped in JS) with
 * `#ad-car-data` (base64 GLB) and `#ad-atlas-data` (base64 atlas, `data-mime`;
 * WebP for Meta, PNG otherwise) injected before the app module script. No external
 * asset URLs.
 *
 * Network variants:
 *   - google:   exitapi.js in head; ZIP with `index.html`
 *   - meta:     single HTML, no external refs
 *   - tiktok:   TikTok SDK at bottom of body before app script; ZIP with `index.html` + `config.json`
 *   - unity:    single HTML, MRAID injected by network, no SDK; CTA required (`mraid.open`)
 *   - applovin: single HTML, MRAID injected by network, no SDK; CTA required (`mraid.open`)
 *   - preview:  single HTML for QA, no network SDK
 *
 * Build env per variant:
 *   AD_PACKAGE=single (meta/unity/applovin/preview) | zip (google/tiktok), `--package` override
 *   VITE_AD_NETWORK=<network>, VITE_CTA_URL=<cta>
 *
 * Outputs:
 *   dist/ad/<network>/index.html
 *   dist/ad/<network>.zip            (google/tiktok)
 *
 * CLI: --network=google|meta|tiktok|unity|applovin|preview|all  --cta=<url>  --package=single|zip
 *      `#` CTA allowed for meta/google/tiktok/preview; MRAID (unity/applovin) fails on `#`/empty.
 *      --network=all builds meta/google/tiktok/preview; skips MRAID with a clear message if no CTA.
 *
 * Exit 0 = ok, 1 = error / hard-stop (e.g. Meta >1.8 MB, invalid HTML/script, bad MRAID CTA).
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { strToU8, zipSync } from "fflate";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST_AD = path.join(ROOT, "dist", "ad");
const MODELS_DIR = path.join(ROOT, "public", "models");

const CAR_GLB = path.join(MODELS_DIR, "coupe-game.glb");
const ATLAS_PNG = path.join(MODELS_DIR, "coupe-atlas.png");
const ATLAS_WEBP = path.join(MODELS_DIR, "coupe-atlas.webp");

const CAR_DATA_ID = "ad-car-data";
const ATLAS_DATA_ID = "ad-atlas-data";

const NETWORKS = ["google", "meta", "tiktok", "unity", "applovin", "preview"];
const MRAID_NETWORKS = new Set(["unity", "applovin"]);
// `--network=all`: Meta/Google/TikTok + preview; MRAID attempted, skipped with a clear message if no CTA.
const ALL_NETWORKS = ["meta", "google", "tiktok", "preview", "unity", "applovin"];
const NON_MRAID_ALWAYS = new Set(["meta", "google", "tiktok", "preview"]);

// Meta single self-contained HTML hard target (plan.md budgets; BUDGETS.metaSingleHtml).
const META_SINGLE_HTML_BUDGET = 1.8 * 1024 * 1024;

// Network SDK allowlist (only external scripts permitted).
const GOOGLE_EXITAPI_SRC = "https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js";
const TIKTOK_SDK_SRC =
  "https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js";
const TIKTOK_CONFIG = { Playable_orientation: 0 };

const EXTERNAL_SCRIPT_ALLOWLIST = new Set([GOOGLE_EXITAPI_SRC, TIKTOK_SDK_SRC]);

const PKG_SINGLE = "single";
const PKG_ZIP = "zip";

function log(...args) {
  process.stdout.write(args.join(" ") + "\n");
}

function fail(message) {
  const error = new Error(message);
  error.hardStop = true;
  throw error;
}

// ---------------------------------------------------------------- CLI parsing

function parseArgs(argv, env = process.env) {
  const args = { network: "preview", cta: undefined, package: undefined };
  // Support both `--flag=value` and `--flag value` (npm consumes `--flag=value`,
  // re-exposing it as `npm_config_<flag>`, and forwards the bare value).
  const readValue = (i, inline) => {
    if (inline !== null) {
      return { value: inline, next: i };
    }
    if (i + 1 < argv.length) {
      return { value: argv[i + 1], next: i + 1 };
    }
    return { value: "", next: i };
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--network" || arg.startsWith("--network=")) {
      const inline = arg.startsWith("--network=") ? arg.slice("--network=".length) : null;
      const { value, next } = readValue(i, inline);
      args.network = value;
      i = next;
    } else if (arg === "--cta" || arg.startsWith("--cta=")) {
      const inline = arg.startsWith("--cta=") ? arg.slice("--cta=".length) : null;
      const { value, next } = readValue(i, inline);
      args.cta = value;
      i = next;
    } else if (arg === "--package" || arg.startsWith("--package=")) {
      const inline = arg.startsWith("--package=") ? arg.slice("--package=".length) : null;
      const { value, next } = readValue(i, inline);
      args.package = value;
      i = next;
    }
  }
  // npm re-exposes `--flag=value` (and `--flag value`) as `npm_config_<flag>` env vars.
  if (env.npm_config_network !== undefined && args.network === "preview") {
    args.network = env.npm_config_network;
  }
  if (env.npm_config_cta !== undefined) {
    args.cta = env.npm_config_cta;
  }
  if (env.npm_config_package !== undefined && args.package === undefined) {
    args.package = env.npm_config_package;
  }
  return args;
}

// ---------------------------------------------------------------- helpers

function attr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tag.match(re);
  if (!m) {
    return null;
  }
  return m[2] ?? m[3] ?? m[4] ?? "";
}

/** Escape `</script` inside inline JS so it can't close the script element. `\/` === `/`. */
function escapeScriptContent(js) {
  return js.replace(/<\/script/gi, "<\\/script");
}

// ---------------------------------------------------------------- CTA / network

function isMraid(network) {
  return MRAID_NETWORKS.has(network);
}

function ctaIsMissing(cta) {
  return cta == null || cta.trim() === "" || cta.trim() === "#";
}

function validateCta(network, cta) {
  if (isMraid(network) && ctaIsMissing(cta)) {
    fail(
      `MRAID network "${network}" requires a real CTA URL: ` +
        `pass --cta=<url> or VITE_CTA_URL=<url>; got ${cta == null ? "(empty)" : JSON.stringify(cta)}. ` +
        `"#" is not allowed for MRAID (mraid.open(CTA_URL)).`,
    );
  }
  return cta ?? "#";
}

function defaultPackage(network) {
  // AD_PACKAGE=single for Meta/Unity/AppLovin/preview; AD_PACKAGE=zip for Google/TikTok.
  return network === "google" || network === "tiktok" ? PKG_ZIP : PKG_SINGLE;
}

// ---------------------------------------------------------------- asset payloads

async function readBase64(file) {
  const buf = await readFile(file);
  return buf.toString("base64");
}

async function buildCarDataScript() {
  if (!existsSync(CAR_GLB)) {
    fail(`Car model not found: ${CAR_GLB}`);
  }
  const base64 = await readBase64(CAR_GLB);
  const rawSize = (await stat(CAR_GLB)).size;
  const html = `<script type="text/plain" id="${CAR_DATA_ID}">${base64}</script>`;
  return { html, rawSize, base64Size: Buffer.byteLength(base64, "utf8") };
}

async function buildAtlasDataScript(network) {
  // Lossless WebP for Meta single build; PNG otherwise.
  const useWebp = network === "meta";
  const file = useWebp ? ATLAS_WEBP : ATLAS_PNG;
  const mime = useWebp ? "image/webp" : "image/png";
  if (!existsSync(file)) {
    fail(`Atlas not found: ${file}`);
  }
  const base64 = await readBase64(file);
  const rawSize = (await stat(file)).size;
  const html = `<script type="text/plain" id="${ATLAS_DATA_ID}" data-mime="${mime}">${base64}</script>`;
  return { html, rawSize, base64Size: Buffer.byteLength(base64, "utf8"), mime, file };
}

// ---------------------------------------------------------------- Vite build

async function viteBuild(outDir, network, cta, pkg) {
  process.env.AD_PACKAGE = pkg;
  process.env.VITE_AD_NETWORK = network; // VITE_AD_NETWORK=<network>; unity/applovin -> MRAID at runtime
  process.env.VITE_CTA_URL = cta; // VITE_CTA_URL=<cta>
  await build({
    root: ROOT,
    logLevel: "silent",
    base: "./",
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: false,
      modulePreload: false, // remove `modulepreload`
    },
  });
}

async function collectEmittedAssets(outDir) {
  const js = [];
  const css = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.name.endsWith(".js")) {
        js.push(full);
      } else if (entry.name.endsWith(".css")) {
        css.push(full);
      }
    }
  }
  await walk(outDir);
  return { js, css };
}

function resolveAsset(outDir, href) {
  const clean = href.split("#")[0].split("?")[0];
  if (/^[a-z]+:\/\//i.test(clean) || clean.startsWith("data:")) {
    return null;
  }
  return path.resolve(outDir, clean.replace(/^\.?\//, ""));
}

// ---------------------------------------------------------------- HTML transform

const APP_SCRIPT_RE =
  /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/i;
const APP_SCRIPT_RE_SRC_FIRST =
  /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*\btype=["']module["'][^>]*>\s*<\/script>/i;
const APP_SCRIPT_ANY_RE =
  /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/i;
const STYLESHEET_RE = /<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi;
const MODULEPRELOAD_RE = /<link\b[^>]*\brel=["']modulepreload["'][^>]*>/gi;
const PRELOAD_RE = /<link\b[^>]*\brel=["']preload["'][^>]*>/gi;

async function inlineHtml({ outDir, network, dataBlocks }) {
  const indexPath = path.join(outDir, "index.html");
  const original = await readFile(indexPath, "utf8");
  let html = original;

  // --- collect CSS hrefs from original, then remove stylesheet links + re-inline ---
  const styles = [];
  for (const tag of original.match(STYLESHEET_RE) ?? []) {
    const href = attr(tag, "href");
    const file = href ? resolveAsset(outDir, href) : null;
    if (file && existsSync(file)) {
      styles.push(await readFile(file, "utf8"));
    }
  }
  html = html.replace(STYLESHEET_RE, "");

  // --- remove modulepreload / preload links (modulePreload disabled; belt & braces) ---
  html = html.replace(MODULEPRELOAD_RE, "");
  html = html.replace(PRELOAD_RE, "");

  // --- find app module script ---
  const appMatch =
    html.match(APP_SCRIPT_RE) ??
    html.match(APP_SCRIPT_RE_SRC_FIRST) ??
    html.match(APP_SCRIPT_ANY_RE);
  if (!appMatch) {
    fail(
      "Could not locate emitted app module script in built HTML; inlining would produce invalid output.",
    );
  }
  const appSrc = appMatch[1];
  html = html.replace(appMatch[0], "");

  const appFile = resolveAsset(outDir, appSrc);
  if (!appFile || !existsSync(appFile)) {
    fail(`Emitted app script not found on disk: ${appSrc}`);
  }
  const appJs = await readFile(appFile, "utf8");
  const inlineAppJs = escapeScriptContent(appJs);

  // --- inject <style> into head ---
  const styleTag = styles.length ? `<style>${styles.join("\n")}</style>` : "";
  if (/<\/head>/i.test(html)) {
    // replacer fn: replacement may contain `$&`/`$'`/`$\`` from minified app CSS/JS
    html = html.replace(/<\/head>/i, () => `${styleTag}</head>`);
  } else {
    html = styleTag + html;
  }

  // --- network SDK injection ---
  let headInjection = "";
  let bodySdk = "";
  if (network === "google") {
    // Google HTML5 exit API — external SDK allowlisted.
    headInjection += `<script src="${GOOGLE_EXITAPI_SRC}"></script>`;
  }
  if (network === "tiktok") {
    // TikTok SDK at bottom of body, before the app script.
    bodySdk += `<script src="${TIKTOK_SDK_SRC}"></script>`;
  }
  if (headInjection) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, () => `${headInjection}</head>`);
    } else {
      html = headInjection + html;
    }
  }

  // --- inject data blocks + sdk + app module before </body> ---
  const injection = `${dataBlocks.join("\n")}\n${bodySdk}\n<script type="module">${inlineAppJs}</script>`;
  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, () => `${injection}</body>`);
  } else {
    html = html + injection;
  }

  return { html, appJsRaw: appJs, appJsInline: inlineAppJs, cssRaw: styles.join("\n") };
}

// ---------------------------------------------------------------- validation

function extractScriptBodies(html) {
  const bodies = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    bodies.push({ attrs: m[1], body: m[2] });
  }
  return bodies;
}

function assertValidOutput(html, network) {
  const problems = [];

  // tag-level scan view: strip base64 data payloads + inline app module body
  const tagScan = html
    .replace(/<script\b[^>]*type=["']text\/plain["'][^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<script type=["']module["']>[\s\S]*?<\/script>/i, "");

  // balanced script tags
  const opens = (html.match(/<script\b/gi) ?? []).length;
  const closes = (html.match(/<\/script\s*>/gi) ?? []).length;
  if (opens !== closes) {
    problems.push(`unbalanced <script> tags: ${opens} open vs ${closes} close`);
  }

  // no `</script` inside any inline script body (would close early / break JS)
  for (const { body } of extractScriptBodies(html)) {
    if (/<\/script/i.test(body)) {
      problems.push("found `</script` inside an inline script body");
    }
  }

  // no `modulepreload`
  if (
    /<link\b[^>]*rel=["']modulepreload["'][^>]*>/i.test(tagScan) ||
    /modulepreload/i.test(tagScan)
  ) {
    problems.push("`modulepreload` still present");
  }

  // no external asset URLs; only allowlisted network SDK scripts
  const tags =
    tagScan.match(/<(script|link|img|iframe|audio|video|source|embed|track)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const isScript = /^<script\b/i.test(tag);
    const src = attr(tag, "src");
    const href = attr(tag, "href");
    const checks = [
      ["src", src],
      ["href", href],
    ];
    for (const [kind, url] of checks) {
      if (!url || url === "#" || url === "") {
        continue;
      }
      const external = /^https?:\/\//i.test(url) || url.startsWith("//");
      if (!external) {
        continue;
      }
      if (isScript && EXTERNAL_SCRIPT_ALLOWLIST.has(url)) {
        continue; // allowlisted network SDK
      }
      const name = tag.match(/^<\w+/)?.[0].slice(1) ?? "tag";
      problems.push(`external ${kind} URL on <${name}>: ${url}`);
    }
    if (isScript && src && /^https?:\/\//i.test(src) && !EXTERNAL_SCRIPT_ALLOWLIST.has(src)) {
      problems.push(`external script src: ${src}`);
    }
  }

  // basic structure
  if (!/^\s*<!doctype html>/i.test(html)) {
    problems.push("missing <!doctype html>");
  }
  if (!/<html[\s>]/i.test(html)) {
    problems.push("missing <html>");
  }
  if (!/<body[\s>]/i.test(html)) {
    problems.push("missing <body>");
  }
  if (!/<\/body>/i.test(html)) {
    problems.push("missing </body>");
  }
  if (!/charset\s*=\s*["']?utf-8/i.test(html)) {
    problems.push("missing UTF-8 charset");
  }

  // data blocks present, before app module script
  const carIdx = html.indexOf(`id="${CAR_DATA_ID}"`);
  const atlasIdx = html.indexOf(`id="${ATLAS_DATA_ID}"`);
  const appIdx = html.indexOf('<script type="module">');
  if (carIdx === -1) {
    problems.push(`missing #${CAR_DATA_ID}`);
  }
  if (atlasIdx === -1) {
    problems.push(`missing #${ATLAS_DATA_ID}`);
  }
  if (appIdx === -1) {
    problems.push("missing inline app module script");
  }
  if (carIdx !== -1 && appIdx !== -1 && carIdx > appIdx) {
    problems.push(`#${CAR_DATA_ID} must precede app module script`);
  }
  if (atlasIdx !== -1 && appIdx !== -1 && atlasIdx > appIdx) {
    problems.push(`#${ATLAS_DATA_ID} must precede app module script`);
  }

  // network SDK placement
  if (network === "google" && !html.includes(GOOGLE_EXITAPI_SRC)) {
    problems.push("Google exitapi.js missing");
  }
  if (network === "tiktok") {
    if (!html.includes(TIKTOK_SDK_SRC)) {
      problems.push("TikTok SDK missing");
    } else if (appIdx !== -1 && html.indexOf(TIKTOK_SDK_SRC) > appIdx) {
      problems.push("TikTok SDK must come before app module script");
    }
  }
  // no MRAID script injection for MRAID networks (network injects it)
  if (isMraid(network)) {
    if (/mraid\.js/i.test(tagScan) || /src=["']mraid/i.test(tagScan)) {
      problems.push("MRAID network must not inject an MRAID script");
    }
  }

  if (problems.length) {
    fail(`Invalid output HTML for "${network}":\n  - ${problems.join("\n  - ")}`);
  }
}

/** Syntax-check the inline app JS with `node --check`. */
async function checkJsSyntax(js, label) {
  const dir = await mkdtemp(path.join(tmpdir(), "ad-js-"));
  const tmp = path.join(dir, `${label}.mjs`);
  try {
    await writeFile(tmp, js, "utf8");
    const res = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8" });
    if (res.status !== 0) {
      fail(`Invalid inline JS for ${label}:\n${res.stderr || res.stdout || "node --check failed"}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- reporting

function kb(bytes) {
  return (bytes / 1024).toFixed(2) + " kB";
}

function reportBreakdown(network, total, components) {
  log(`\n[${network}] size report`);
  log(`  total self-contained HTML : ${total} B (${kb(total)})`);
  for (const [name, bytes] of components) {
    log(`    ${name.padEnd(30)} ${String(bytes).padStart(9)} B  ${kb(bytes)}`);
  }
}

// ---------------------------------------------------------------- per network

async function buildOne(network, cta, pkgOverride) {
  const ctaResolved = validateCta(network, cta);
  const pkg = pkgOverride ?? defaultPackage(network);
  if (pkg !== PKG_SINGLE && pkg !== PKG_ZIP) {
    fail(`Unknown --package=${pkg}; expected "single" or "zip".`);
  }
  const outputZip = pkg === PKG_ZIP;

  const outDir = await mkdtemp(path.join(tmpdir(), `ad-build-${network}-`));
  try {
    await viteBuild(outDir, network, ctaResolved, pkg);

    const { js } = await collectEmittedAssets(outDir);
    if (js.length === 0) {
      fail(`No JavaScript emitted for "${network}".`);
    }

    const carData = await buildCarDataScript();
    const atlasData = await buildAtlasDataScript(network);

    const { html, appJsRaw, appJsInline, cssRaw } = await inlineHtml({
      outDir,
      network,
      dataBlocks: [carData.html, atlasData.html],
    });

    // ---- hard stop: invalid HTML / script ----
    assertValidOutput(html, network);
    await checkJsSyntax(appJsInline, `app-${network}`);

    const total = Buffer.byteLength(html, "utf8");

    // component breakdown
    const appJsBytes = Buffer.byteLength(appJsRaw, "utf8");
    const cssBytes = Buffer.byteLength(cssRaw, "utf8");
    const dataBlocksBytes = Buffer.byteLength(carData.html + atlasData.html, "utf8");
    const skeletonBytes = Math.max(0, total - appJsBytes - cssBytes - dataBlocksBytes);
    const sdkBytes =
      network === "google"
        ? Buffer.byteLength(`<script src="${GOOGLE_EXITAPI_SRC}"></script>`, "utf8")
        : network === "tiktok"
          ? Buffer.byteLength(`<script src="${TIKTOK_SDK_SRC}"></script>`, "utf8")
          : 0;

    const components = [
      ["app JS (minified, raw)", appJsBytes],
      ["app CSS (inlined)", cssBytes],
      [`embedded ${CAR_DATA_ID} (base64 GLB)`, carData.base64Size + 58],
      [`embedded ${ATLAS_DATA_ID} (base64 ${atlasData.mime})`, atlasData.base64Size + 80],
      ["network SDK tag", sdkBytes],
      ["HTML skeleton / other", Math.max(0, skeletonBytes - sdkBytes)],
    ];

    reportBreakdown(network, total, components);
    log(
      `    raw GLB bytes                      ${String(carData.rawSize).padStart(9)} B  ${kb(carData.rawSize)}`,
    );
    log(
      `    raw atlas bytes (${path.basename(atlasData.file).padEnd(18)}) ${String(atlasData.rawSize).padStart(9)} B  ${kb(atlasData.rawSize)}`,
    );
    log(
      `    atlas mime=${atlasData.mime}  package=${pkg}  VITE_AD_NETWORK=${network}  CTA=${JSON.stringify(ctaResolved)}`,
    );

    // ---- Meta budget hard stop ----
    if (network === "meta" && total > META_SINGLE_HTML_BUDGET) {
      fail(
        `META BUDGET EXCEEDED: ${total} B (${kb(total)}) > ${META_SINGLE_HTML_BUDGET} B (1.8 MB).\n` +
          `Exact components:\n${components.map(([n, b]) => `  ${n}: ${b} B`).join("\n")}\n` +
          `Not silently relaxing the budget.`,
      );
    }

    // ---- write outputs ----
    const outDirOut = path.join(DIST_AD, network);
    await mkdir(outDirOut, { recursive: true });
    const indexPath = path.join(outDirOut, "index.html");
    await writeFile(indexPath, html, "utf8");

    const written = [indexPath];
    let zipPath = null;
    let zipSize = null;

    // Google/TikTok always emit a ZIP (req: ZIP with index.html); `--package=zip` forces ZIP.
    const makeZip = outputZip || network === "google" || network === "tiktok";
    if (makeZip) {
      const zipFiles = { "index.html": strToU8(html) };
      if (network === "tiktok") {
        const configJson = JSON.stringify(TIKTOK_CONFIG) + "\n";
        const configPath = path.join(outDirOut, "config.json");
        await writeFile(configPath, configJson, "utf8");
        written.push(configPath);
        zipFiles["config.json"] = strToU8(configJson);
      }
      const zipped = zipSync(zipFiles, { level: 9 });
      zipPath = path.join(DIST_AD, `${network}.zip`);
      await writeFile(zipPath, Buffer.from(zipped));
      zipSize = zipped.length;
      written.push(zipPath);
      log(
        `  zip: ${zipPath}  ${zipSize} B (${kb(zipSize)})  files=${Object.keys(zipFiles).length}`,
      );
    }

    return { network, total, zipPath, zipSize, written };
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const requested = args.network;
  const cta = args.cta ?? process.env.VITE_CTA_URL ?? "#";
  const pkgOverride = args.package;
  if (pkgOverride !== undefined && pkgOverride !== PKG_SINGLE && pkgOverride !== PKG_ZIP) {
    fail(`Unknown --package=${args.package}; expected "single" or "zip".`);
  }

  await mkdir(DIST_AD, { recursive: true });

  let networks;
  if (requested === "all") {
    networks = ALL_NETWORKS;
  } else {
    if (!NETWORKS.includes(requested)) {
      fail(`Unknown --network=${requested}; expected ${NETWORKS.join("|")}|all.`);
    }
    networks = [requested];
  }

  const results = [];
  for (const network of networks) {
    if (
      requested === "all" &&
      !NON_MRAID_ALWAYS.has(network) &&
      isMraid(network) &&
      ctaIsMissing(cta)
    ) {
      // --network=all: skip MRAID with a clear message if no CTA.
      log(
        `\n[${network}] SKIPPED (MRAID): no CTA. ` +
          `Pass --cta=<url> / VITE_CTA_URL=<url> to build MRAID (mraid.open(CTA_URL)); "#" is not allowed.`,
      );
      continue;
    }
    const result = await buildOne(network, cta, pkgOverride);
    results.push(result);
  }

  log(`\n=== summary ===`);
  for (const r of results) {
    log(
      `  ${r.network.padEnd(10)} index.html ${String(r.total).padStart(9)} B (${kb(r.total)})` +
        (r.zipPath ? `   zip ${String(r.zipSize).padStart(9)} B (${kb(r.zipSize)})` : ""),
    );
  }
  log(`\nArtifacts under ${DIST_AD}`);
}

main().catch((error) => {
  console.error(`\n[build-ad] FAILED: ${error?.message ?? error}`);
  if (error?.stack && !error?.hardStop) {
    console.error(error.stack);
  }
  process.exit(1);
});
