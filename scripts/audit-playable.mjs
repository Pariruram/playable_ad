#!/usr/bin/env node
/**
 * T5.3 — `scripts/audit-playable.mjs`
 *
 * Playable-ad compliance audit for `dist/ad/<network>/index.html` + sibling ZIPs.
 *
 * Per network (meta | google | tiktok | unity | applovin | mraid | ...) it checks:
 *
 *   SIZE
 *     - Meta single HTML ≤ 1.8 MB target / hard 2 MB cap; all other single HTML ≤ 5 MB.
 *     - ZIP ≤ 5 MB compressed and ≤ 512 files.
 *
 *   SINGLE-FILE HTML (every `<network>/index.html`, and `index.html` inside ZIPs)
 *     - no `<script src>` / `<link href>` except the network-SDK allowlist:
 *         Google   `https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js`
 *         TikTok   `https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js`
 *     - no external asset URLs (`http(s)://` / protocol-relative) in `src` / `href` /
 *       `srcset` / `poster` / `data` / `action` / CSS `url(...)` / `@import`, except
 *       allowlisted network SDKs and `http://www.w3.org/2000/svg` / `.../xhtml` namespaces.
 *       `data:` / `blob:` / `#` / relative URLs are fine. (Embedded base64 `<script
 *       type="text/plain">` payloads are stripped before scanning; three.js retains
 *       internal `fetch` strings in the embedded build but makes no network requests —
 *       this audit checks external URLs, not blanket `fetch`.)
 *     - no `localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`,
 *       `eval(`, `new Function`.
 *     - network SDK placement: Google requires exitapi.js in `<head>`; TikTok requires
 *       its SDK `<script src>` before the app module; MRAID networks inject MRAID
 *       (no `mraid.js` shipped).
 *
 *   CTA — exactly the own adapter, nothing foreign
 *     - Meta       `FbPlayableAd.onCTAClick`  (`FbPlayableAd` + `onCTAClick(`; the built
 *                  bundle has 2 `FbPlayableAd` occurrences: window read + warn string;
 *                  that is correct and not "only 1 string".)
 *     - Google     `ExitApi.exit`             (`ExitApi` + `.exit(`; `exitapi.js` allowlisted)
 *     - TikTok     `openAppStore`
 *     - Unity/AppLovin `mraid.open`
 *     - own CTA call present exactly once; no foreign network CTA token present.
 *
 *   TAGS
 *     - `<meta name="ad.orientation">`, `<!doctype html>`, `<html>`, `<body>…</body>`,
 *       UTF-8 `<meta charset="utf-8">`, no source maps (`sourceMappingURL`, `.map`).
 *     - Google: explicit SVG closing tags — no self-closing `<path …/>` `<circle …/>` etc.
 *
 *   TIKTOK ZIP
 *     - ZIP contains `index.html` + `config.json`; `config.json` has `Playable_orientation`.
 *
 * OUTPUT
 *   Writes `dist/ad/report.json`: per-network pass/fail, bytes, checks, failure reasons.
 *   Exit 1 on any failure. Writes nothing on a clean run besides `report.json`.
 *
 * CLI
 *   node scripts/audit-playable.mjs [--dist=dist/ad] [--out=<report path>]
 *   node scripts/audit-playable.mjs --fixture=<html file> [--network=<name>]
 *        Audit a single HTML file; does not write report.json. Exit 1 if it fails.
 *
 * `auditHtml(html, { network, source, bytes })` is exported for reuse / broken-fixture tests.
 *
 * No runtime dependencies; `fflate` (devDependency) is used for ZIP inspection.
 */
import { readFile, readdir, writeFile, mkdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { unzipSync, strFromU8 } from "fflate";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DIST_AD = path.join(ROOT, "dist", "ad");
// default report path is dist/ad/report.json (see `main`)
const MiB = 1024 * 1024;

// ------------------------------------------------------------------ size caps
const SIZE = {
  metaTarget: 1.8 * MiB, // Meta ≤1.8 MB target
  metaHard: 2 * MiB, // Meta hard 2 MB cap
  singleMax: 5 * MiB, // other single HTML ≤5 MB
  zipMax: 5 * MiB, // ZIP ≤5 MB compressed
  zipMaxFiles: 512, // ZIP ≤512 files
};

// ------------------------------------------------------- network SDK allowlist
const GOOGLE_EXITAPI_SRC = "https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js";
const TIKTOK_SDK_SRC =
  "https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/playable/sdk/playable-sdk.js";
const SCRIPT_SRC_ALLOWLIST = new Set([GOOGLE_EXITAPI_SRC, TIKTOK_SDK_SRC]);
const LINK_HREF_ALLOWLIST = new Set([GOOGLE_EXITAPI_SRC, TIKTOK_SDK_SRC]);

// `http://www.w3.org/2000/svg` / xhtml namespaces are not network requests.
const NAMESPACE_ALLOWLIST = new Set([
  "http://www.w3.org/2000/svg",
  "http://www.w3.org/1999/xhtml",
  "http://www.w3.org/1999/xlink",
  "https://www.w3.org/2000/svg",
  "https://www.w3.org/1999/xhtml",
  "https://www.w3.org/1999/xlink",
]);

// ----------------------------------------------------------- forbidden APIs
const FORBIDDEN = [
  { name: "localStorage", re: /\blocalStorage\b/ },
  { name: "sessionStorage", re: /\bsessionStorage\b/ },
  { name: "document.cookie", re: /\bdocument\s*\.\s*cookie\b/ },
  { name: "indexedDB", re: /\bindexedDB\b/ },
  { name: "eval(", re: /\beval\s*\(/ },
  { name: "new Function", re: /\bnew\s+Function\b/ },
];

// --------------------------------------------------------------- CTA tokens
const CTA_TOKENS = ["ExitApi", "FbPlayableAd", "onCTAClick", "mraid.open", "openAppStore"];

function mraidOpenPresent(scan) {
  return /\bmraid\s*!?\s*\.\s*open\s*\(/.test(scan);
}

/** CTA rule per network family. */
function ctaSpecFor(family) {
  switch (family) {
    case "meta":
      return {
        label: "FbPlayableAd.onCTAClick",
        adapter: /\bFbPlayableAd\b/,
        adapterName: "FbPlayableAd",
        callPresent: (s) => /\bonCTAClick\s*\(/.test(s),
        ownTokens: ["FbPlayableAd", "onCTAClick"],
      };
    case "google":
      return {
        label: "ExitApi.exit",
        adapter: /\bExitApi\b/,
        adapterName: "ExitApi",
        callPresent: (s) => /\bExitApi\s*\.\s*exit\s*\(/.test(s) || /\.\s*exit\s*\(/.test(s),
        ownTokens: ["ExitApi"],
      };
    case "tiktok":
      return {
        label: "openAppStore",
        adapter: /\bopenAppStore\b/,
        adapterName: "openAppStore",
        callPresent: (s) => /\bopenAppStore\s*\(/.test(s) || /\bopenAppStore\b/.test(s),
        ownTokens: ["openAppStore"],
      };
    case "mraid":
      return {
        label: "mraid.open",
        adapter: /\bmraid\b/,
        adapterName: "mraid",
        callPresent: mraidOpenPresent,
        ownTokens: ["mraid.open"],
      };
    default:
      return null;
  }
}

function canonicalFamily(network) {
  const n = String(network || "").toLowerCase();
  if (n === "meta" || n === "facebook" || n === "instagram") return "meta";
  if (n === "google" || n === "google-ads" || n === "admob") return "google";
  if (n === "tiktok" || n === "tik-tok") return "tiktok";
  if (n === "unity" || n === "applovin" || n === "mraid" || n === "unity-ads") return "mraid";
  return n;
}

function networkKey(network) {
  const n = String(network || "").toLowerCase();
  if (n === "applovin") return "applovin";
  if (n === "unity") return "unity";
  if (n === "mraid") return "mraid";
  return canonicalFamily(network);
}

// ------------------------------------------------------------- HTML scanning
const DATA_BLOCK_RE = /<script\b[^>]*\btype=["']text\/plain["'][^>]*>[\s\S]*?<\/script>/gi;

/** Remove embedded base64 `<script type="text/plain">` payloads before scanning. */
function stripDataBlocks(html) {
  return html.replace(DATA_BLOCK_RE, "");
}

/** Pull an attribute value out of a single tag. */
function attr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tag.match(re);
  if (!m) return null;
  return m[2] ?? m[3] ?? m[4] ?? "";
}

function countMatches(s, re) {
  return (s.match(re) ?? []).length;
}

// ------------------------------------------------------- external URL checks
function isExternalUrl(u) {
  const v = (u || "").trim();
  if (!v) return false;
  if (v === "#" || v.startsWith("#")) return false;
  if (/^data:/i.test(v)) return false;
  if (/^blob:/i.test(v)) return false;
  if (/^about:/i.test(v)) return false;
  if (/^https?:\/\//i.test(v)) return true;
  if (v.startsWith("//")) return true;
  return false;
}

function isAllowedExternalUrl(u) {
  const v = (u || "").trim();
  if (NAMESPACE_ALLOWLIST.has(v)) return true;
  // w3.org namespace URLs are never network requests
  if (/^https?:\/\/(www\.)?w3\.org\//i.test(v)) return true;
  if (SCRIPT_SRC_ALLOWLIST.has(v)) return true;
  if (LINK_HREF_ALLOWLIST.has(v)) return true;
  return false;
}

const ASSET_ATTRS = [
  "src",
  "xlink:href",
  "srcset",
  "poster",
  "data",
  "action",
  "formaction",
  "background",
  "href",
];

/** Collect external asset URLs from tags + CSS. `<a href>` is navigation, not an asset. */
function findExternalAssetUrls(scan) {
  const found = [];
  const tags = scan.match(/<[a-zA-Z][^>]*>/g) ?? [];
  for (const tag of tags) {
    const nameMatch = tag.match(/^<([a-zA-Z][\w-]*)/);
    const tagName = (nameMatch?.[1] || "").toLowerCase();
    const isAnchor = tagName === "a";
    const attrs = ASSET_ATTRS.filter((a) => a !== "href" || !isAnchor);
    for (const a of attrs) {
      const v = attr(tag, a);
      if (!v) continue;
      // srcset: comma-separated list of "url descriptor"
      const urls = a === "srcset" ? v.split(",").map((x) => x.trim().split(/\s+/)[0]) : [v];
      for (const u of urls) {
        if (isExternalUrl(u) && !isAllowedExternalUrl(u)) {
          found.push({ attr: a, tag: tagName, url: u });
        }
      }
    }
  }
  // CSS url(...) + @import
  const cssUrl = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
  let m;
  while ((m = cssUrl.exec(scan))) {
    const u = m[2].trim();
    if (isExternalUrl(u) && !isAllowedExternalUrl(u))
      found.push({ attr: "css-url", tag: "style", url: u });
  }
  const cssImport = /@import\s+(?:url\()?\s*(["']?)([^"')\s;]+)\1/gi;
  while ((m = cssImport.exec(scan))) {
    const u = m[2].trim();
    if (isExternalUrl(u) && !isAllowedExternalUrl(u))
      found.push({ attr: "css-import", tag: "style", url: u });
  }
  // JS asset sinks. NOT a blanket `fetch` check (three.js keeps internal `fetch`
  // strings but makes no network requests in the embedded build); only flag
  // *external* URLs passed to request/asset sinks.
  const jsSinks = [
    { re: /\.\s*src\s*=\s*(["'`])((?:https?:\/\/|\/\/)[^"'`\s]+)\1/gi, attr: "js-src-assign" },
    {
      re: /\bsetAttribute\s*\(\s*["']src["']\s*,\s*(["'])(https?:\/\/[^"')]+|\/\/[^"')]+)\1/gi,
      attr: "js-setAttribute-src",
    },
    { re: /\bfetch\s*\(\s*(["'`])((?:https?:\/\/|\/\/)[^"'`\s]+)\1/gi, attr: "js-fetch" },
    { re: /\bsendBeacon\s*\(\s*(["'`])((?:https?:\/\/|\/\/)[^"'`\s]+)\1/gi, attr: "js-sendBeacon" },
    {
      re: /\bnew\s+(?:WebSocket|EventSource)\s*\(\s*(["'`])((?:wss?:\/\/|https?:\/\/|\/\/)[^"'`\s]+)\1/gi,
      attr: "js-socket",
    },
    {
      re: /\bXMLHttpRequest\b[\s\S]{0,200}?\.\s*open\s*\([^,]+,\s*(["'])(https?:\/\/[^"')]+|\/\/[^"')]+)\1/gi,
      attr: "js-xhr",
    },
    {
      re: /\bimport\s*\(\s*(["'`])(https?:\/\/[^"'`\s]+|\/\/[^"'`\s]+)\1/gi,
      attr: "js-dynamic-import",
    },
  ];
  for (const { re, attr: a } of jsSinks) {
    re.lastIndex = 0;
    let mm;
    while ((mm = re.exec(scan))) {
      const u = (mm[2] ?? "").trim();
      if ((isExternalUrl(u) || /^wss?:\/\//i.test(u)) && !isAllowedExternalUrl(u)) {
        found.push({ attr: a, tag: "js", url: u });
      }
    }
  }
  return found;
}

// ------------------------------------------------------- script/link checks
function findScriptSrcViolations(scan) {
  const out = [];
  const re = /<script\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(scan))) {
    const tagAttrs = m[1] || "";
    const src = attr(`<script ${tagAttrs}>`, "src");
    if (!src) continue;
    if (SCRIPT_SRC_ALLOWLIST.has(src)) continue;
    out.push(src);
  }
  return out;
}

function findLinkHrefViolations(scan) {
  const out = [];
  const re = /<link\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(scan))) {
    const tagAttrs = m[1] || "";
    const href = attr(`<link ${tagAttrs}>`, "href");
    if (!href) continue;
    if (href === "#" || href === "") continue;
    if (!isExternalUrl(href)) continue; // relative stylesheet/icon links are not external
    if (LINK_HREF_ALLOWLIST.has(href) || SCRIPT_SRC_ALLOWLIST.has(href)) continue;
    if (NAMESPACE_ALLOWLIST.has(href)) continue;
    out.push(href);
  }
  return out;
}

// --------------------------------------------------------------- SVG checks
const SVG_ELEMENTS = [
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "image",
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textPath",
  "stop",
  "marker",
  "clipPath",
  "mask",
  "pattern",
  "linearGradient",
  "radialGradient",
  "filter",
  "title",
  "desc",
  "view",
  "switch",
  "foreignObject",
];
const SELF_CLOSING_SVG_RE = new RegExp(`<(${SVG_ELEMENTS.join("|")})\\b[^>]*\\/\\s*>`, "gi");

/** Google requires explicit end tags for inline SVG; no `<path …/>`. */
function findSelfClosingSvg(scan) {
  const out = [];
  let m;
  SELF_CLOSING_SVG_RE.lastIndex = 0;
  while ((m = SELF_CLOSING_SVG_RE.exec(scan))) out.push(m[0]);
  return out;
}

// --------------------------------------------------------------- source maps
function hasSourceMaps(scan) {
  if (/\bsourceMappingURL\b/i.test(scan)) return true;
  // `.map` file referenced from a URL attribute / CSS url(); NOT JS `.map` access
  if (/\b(?:src|href|xlink:href)\s*=\s*["'][^"']*\.map(["'])/i.test(scan)) return true;
  if (/url\(\s*["']?[^"')]*\.map["']?\s*\)/i.test(scan)) return true;
  return false;
}

// --------------------------------------------------------------- main audit
function check(name, ok, detail) {
  return { name, ok: Boolean(ok), detail: detail == null ? "" : String(detail) };
}

/**
 * Audit a single self-contained HTML document.
 * @returns {{network, source, ok, bytes, checks, failures}}
 */
export function auditHtml(html, options = {}) {
  const network = options.network ?? "unknown";
  const source = options.source ?? null;
  const family = canonicalFamily(network);
  const scan = stripDataBlocks(html);
  const bytes = options.bytes ?? Buffer.byteLength(html, "utf8");
  const checks = [];

  // ---------------------------------------------------------- size cap
  const isMeta = family === "meta";
  const hardCap = isMeta ? SIZE.metaHard : SIZE.singleMax;
  const targetCap = isMeta ? SIZE.metaTarget : SIZE.singleMax;
  checks.push(check("sizeTarget", bytes <= targetCap, `${bytes} B ≤ ${targetCap} B`));
  checks.push(check("sizeCap", bytes <= hardCap, `${bytes} B ≤ ${hardCap} B`));

  // ---------------------------------------------------------- structure
  checks.push(check("doctype", /^\s*<!doctype\s+html\s*>/i.test(html), "<!doctype html>"));
  checks.push(check("htmlTag", /<html[\s>]/i.test(scan), "<html>"));
  checks.push(
    check("bodyTag", /<body[\s>]/i.test(scan) && /<\/body\s*>/i.test(scan), "<body>…</body>"),
  );
  checks.push(
    check("utf8", /<meta\b[^>]*\bcharset\s*=\s*["']?\s*utf-8/i.test(scan), "UTF-8 meta charset"),
  );
  checks.push(
    check(
      "adOrientation",
      /<meta\b[^>]*\bname=["']ad\.orientation["'][^>]*>/i.test(scan),
      '<meta name="ad.orientation">',
    ),
  );

  // ---------------------------------------------------------- no source maps
  checks.push(check("noSourceMaps", !hasSourceMaps(scan), "no sourceMappingURL / .map"));

  // -------------------------------------------------- script src / link href
  const scriptViolations = findScriptSrcViolations(scan);
  checks.push(
    check(
      "scriptSrc",
      scriptViolations.length === 0,
      scriptViolations.length
        ? `disallowed <script src>: ${scriptViolations.join(", ")}`
        : "no <script src> except SDK allowlist",
    ),
  );
  const linkViolations = findLinkHrefViolations(scan);
  checks.push(
    check(
      "linkHref",
      linkViolations.length === 0,
      linkViolations.length
        ? `disallowed <link href>: ${linkViolations.join(", ")}`
        : "no external <link href>",
    ),
  );

  // ------------------------------------------------------ no external assets
  const externalAssets = findExternalAssetUrls(scan);
  checks.push(
    check(
      "noExternalAssetUrls",
      externalAssets.length === 0,
      externalAssets.length
        ? externalAssets.map((x) => `${x.attr}=${x.url}`).join("; ")
        : "no external asset URLs",
    ),
  );

  // ---------------------------------------------------------- forbidden APIs
  const forbiddenHits = FORBIDDEN.filter((f) => f.re.test(scan)).map((f) => f.name);
  checks.push(
    check(
      "forbiddenApis",
      forbiddenHits.length === 0,
      forbiddenHits.length
        ? `found: ${forbiddenHits.join(", ")}`
        : "no localStorage/sessionStorage/cookie/indexedDB/eval/new Function",
    ),
  );

  // ------------------------------------------------------- network SDK rules
  if (family === "google") {
    const hasExitApi = scan.includes(GOOGLE_EXITAPI_SRC);
    checks.push(
      check("networkSdk", hasExitApi, `Google exitapi.js in head (${GOOGLE_EXITAPI_SRC})`),
    );
  } else if (family === "tiktok") {
    const sdkIdx = scan.indexOf(TIKTOK_SDK_SRC);
    const appIdx = scan.indexOf('<script type="module">');
    const ok = sdkIdx !== -1 && (appIdx === -1 || sdkIdx < appIdx);
    checks.push(check("networkSdk", ok, `TikTok SDK before app module (${TIKTOK_SDK_SRC})`));
  } else if (family === "mraid") {
    const noMraidJs = !/\bmraid\.js\b/i.test(scan) && !/src=["']mraid/i.test(scan);
    checks.push(check("networkSdk", noMraidJs, "MRAID injected by network; no mraid.js shipped"));
  } else {
    checks.push(check("networkSdk", true, "no external network SDK required"));
  }

  // ------------------------------------------------------------------ CTA
  const spec = ctaSpecFor(family);
  if (spec) {
    const adapterPresent = spec.adapter.test(scan);
    const callPresent = spec.callPresent(scan);
    const ownSet = new Set(spec.ownTokens);
    const foreign = [];
    for (const tok of CTA_TOKENS) {
      if (ownSet.has(tok)) continue;
      if (tok === "mraid.open") {
        if (mraidOpenPresent(scan)) foreign.push(tok);
      } else if (scan.includes(tok)) {
        foreign.push(tok);
      }
    }
    // CTA call-site count. Built bundles minify the callee
    // (`e=window?.X;e?e():…`, `mraid.open`, `window.openAppStore` read + alias call),
    // so match both contiguous and alias-minified forms. Warn strings that merely
    // name the adapter (`openAppStore is unavailable`, …) are excluded.
    // Runtime once-only is `createOnce`.
    const callScan = scan;
    let ctaCallCount = 0;
    if (family === "meta") ctaCallCount = countMatches(callScan, /\bonCTAClick\s*\(/g);
    else if (family === "google")
      ctaCallCount =
        countMatches(callScan, /\.\s*exit\s*\(/g) ||
        countMatches(callScan, /\bExitApi\s*\.\s*exit\s*\(/g);
    else if (family === "tiktok") {
      const direct = countMatches(callScan, /\bopenAppStore\s*\(/g); // window.openAppStore(...)
      const reads = countMatches(
        callScan.replace(/\bopenAppStore\s+is\s+unavailable\b/gi, ""),
        /\bopenAppStore\b/g,
      ); // minified read + alias call
      ctaCallCount = direct > 0 ? direct : reads;
    } else if (family === "mraid")
      ctaCallCount = countMatches(callScan, /\bmraid\s*!?\s*\.\s*open\s*\(/g);

    const ctaOk = adapterPresent && callPresent && foreign.length === 0 && ctaCallCount === 1;
    checks.push(
      check(
        "cta",
        ctaOk,
        `${spec.label}: adapter=${adapterPresent} call=${callPresent} ctaCallCount=${ctaCallCount}` +
          (family === "meta"
            ? ` FbPlayableAdOccurrences=${countMatches(scan, /\bFbPlayableAd\b/g)}`
            : "") +
          (foreign.length ? ` foreign=[${foreign.join(",")}]` : ""),
      ),
    );
  } else {
    checks.push(check("cta", true, `no per-network CTA rule for "${network}"`));
  }

  // --------------------------------------------- Google explicit SVG end tags
  if (family === "google") {
    const selfClosing = findSelfClosingSvg(scan);
    checks.push(
      check(
        "googleExplicitSvgClosing",
        selfClosing.length === 0,
        selfClosing.length
          ? `self-closing SVG: ${selfClosing.slice(0, 5).join(" ")}`
          : "explicit SVG end tags",
      ),
    );
  }

  const failures = checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`);
  return { network, source, ok: failures.length === 0, bytes, checks, failures };
}

// ------------------------------------------------------------------ ZIP audit
function readZipEntries(buf) {
  const entries = unzipSync(new Uint8Array(buf));
  const out = [];
  for (const [name, data] of Object.entries(entries)) {
    out.push({ name, data });
  }
  return out;
}

async function auditZip(zipPath, network) {
  const checks = [];
  const raw = await readFile(zipPath);
  const zipBytes = raw.length;
  const zipName = path.basename(zipPath);

  checks.push(check("zipSizeCap", zipBytes <= SIZE.zipMax, `${zipBytes} B ≤ ${SIZE.zipMax} B`));

  let entries;
  try {
    entries = readZipEntries(raw);
  } catch (e) {
    checks.push(check("zipReadable", false, `unzip failed: ${e?.message ?? e}`));
    return { checks, bytes: zipBytes, fileCount: 0, innerHtml: null };
  }
  checks.push(check("zipReadable", true, `${entries.length} entries`));
  checks.push(
    check(
      "zipFileCount",
      entries.length <= SIZE.zipMaxFiles,
      `${entries.length} ≤ ${SIZE.zipMaxFiles}`,
    ),
  );

  const names = entries.map((e) => e.name.replace(/\\/g, "/"));
  // no source maps inside ZIP
  const maps = names.filter((n) => /\.map$/i.test(n) || /sourceMappingURL/i.test(n));
  checks.push(
    check(
      "zipNoSourceMaps",
      maps.length === 0,
      maps.length ? `maps: ${maps.join(", ")}` : "no .map entries",
    ),
  );

  const hasIndex = names.includes("index.html") || names.some((n) => n.endsWith("/index.html"));
  checks.push(check("zipIndexHtml", hasIndex, "index.html at ZIP root"));

  // inner index.html
  const indexEntry =
    entries.find((e) => e.name.replace(/\\/g, "/") === "index.html") ??
    entries.find((e) => e.name.endsWith("index.html"));
  let innerHtml = null;
  if (indexEntry) innerHtml = strFromU8(indexEntry.data);

  // TikTok config
  if (canonicalFamily(network) === "tiktok") {
    const cfgEntry = entries.find((e) => e.name.replace(/\\/g, "/") === "config.json");
    let cfgOk = false;
    let cfgDetail = "config.json missing";
    if (cfgEntry) {
      try {
        const cfg = JSON.parse(strFromU8(cfgEntry.data));
        cfgOk = Object.prototype.hasOwnProperty.call(cfg, "Playable_orientation");
        cfgDetail = cfgOk
          ? `Playable_orientation=${JSON.stringify(cfg.Playable_orientation)}`
          : "config.json lacks Playable_orientation";
      } catch (e) {
        cfgDetail = `config.json invalid JSON: ${e?.message ?? e}`;
      }
    }
    checks.push(check("tiktokConfig", cfgOk, cfgDetail));
  }

  return { checks, bytes: zipBytes, fileCount: entries.length, innerHtml, zipName };
}

// ------------------------------------------------------------------- network
async function auditNetwork(distAd, network) {
  const dir = path.join(distAd, network);
  const indexPath = path.join(dir, "index.html");
  const html = await readFile(indexPath, "utf8");
  const info = await stat(indexPath);
  const htmlBytes = info.size;

  const base = auditHtml(html, {
    network,
    source: path.relative(ROOT, indexPath),
    bytes: htmlBytes,
  });
  const checks = [...base.checks];
  const bytes = { html: htmlBytes, zip: null };
  let zipFileCount = null;

  // sibling ZIP: dist/ad/<network>.zip
  const zipPath = path.join(distAd, `${network}.zip`);
  const zipExpected =
    canonicalFamily(network) === "google" || canonicalFamily(network) === "tiktok";
  if (existsSync(zipPath)) {
    const zip = await auditZip(zipPath, network);
    checks.push(...zip.checks.map((c) => ({ ...c, name: `zip:${c.name}` })));
    bytes.zip = zip.bytes;
    zipFileCount = zip.fileCount;
    // audit inner index.html too
    if (zip.innerHtml != null) {
      const inner = auditHtml(zip.innerHtml, {
        network,
        source: `${network}.zip!index.html`,
        bytes: Buffer.byteLength(zip.innerHtml, "utf8"),
      });
      // inner HTML in ZIP shares all rules; merge as zip-prefixed checks
      checks.push(...inner.checks.map((c) => ({ ...c, name: `zip:html:${c.name}`, ok: c.ok })));
    }
  } else if (zipExpected) {
    checks.push(check("zipPresent", false, `expected ${network}.zip`));
  }

  const failures = checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`);
  return {
    network,
    key: networkKey(network),
    pass: failures.length === 0,
    ok: failures.length === 0,
    bytes,
    bytesHtml: bytes.html,
    zipBytes: bytes.zip,
    zipFileCount,
    checks,
    failures,
  };
}

// --------------------------------------------------------------------- CLI
function parseArgs(argv, env = process.env) {
  const args = { dist: DEFAULT_DIST_AD, out: null, network: null, fixture: null };
  const readValue = (i, inline) => {
    if (inline !== null) return { value: inline, next: i };
    if (i + 1 < argv.length) return { value: argv[i + 1], next: i + 1 };
    return { value: "", next: i };
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf("=");
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const inline = eq === -1 ? null : arg.slice(eq + 1);
    if (flag === "--dist") {
      const r = readValue(i, inline);
      args.dist = r.value;
      i = r.next;
    } else if (flag === "--out") {
      const r = readValue(i, inline);
      args.out = r.value;
      i = r.next;
    } else if (flag === "--network") {
      const r = readValue(i, inline);
      args.network = r.value;
      i = r.next;
    } else if (flag === "--fixture") {
      const r = readValue(i, inline);
      args.fixture = r.value;
      i = r.next;
    }
  }
  if (env.npm_config_dist && args.dist === DEFAULT_DIST_AD) args.dist = env.npm_config_dist;
  if (env.npm_config_out && !args.out) args.out = env.npm_config_out;
  if (env.npm_config_network && !args.network) args.network = env.npm_config_network;
  if (env.npm_config_fixture && !args.fixture) args.fixture = env.npm_config_fixture;
  return args;
}

function printChecks(net) {
  const line = (ok) => (ok ? "PASS" : "FAIL");
  process.stdout.write(
    `\n[${net.network}] ${net.pass ? "PASS" : "FAIL"}  html=${net.bytesHtml ?? net.bytes?.html ?? "?"} B` +
      (net.zipBytes != null ? `  zip=${net.zipBytes} B  zipFiles=${net.zipFileCount}` : "") +
      "\n",
  );
  for (const c of net.checks) {
    process.stdout.write(`  ${line(c.ok)} ${c.name}${c.detail ? ` — ${c.detail}` : ""}\n`);
  }
}

async function runFixture(args) {
  const fixturePath = path.resolve(args.fixture);
  const html = await readFile(fixturePath, "utf8");
  const network = args.network ?? inferNetworkFromPath(fixturePath) ?? "meta";
  const result = auditHtml(html, {
    network,
    source: fixturePath,
    bytes: Buffer.byteLength(html, "utf8"),
  });
  printChecks({
    ...result,
    network,
    bytesHtml: result.bytes,
    bytes: { html: result.bytes },
    zipBytes: null,
    zipFileCount: null,
    pass: result.ok,
  });
  process.stdout.write(
    `\nfixture ${fixturePath} (network=${network}): ${result.ok ? "PASS" : "FAIL"}\n`,
  );
  if (result.failures.length) {
    process.stdout.write("failures:\n" + result.failures.map((f) => `  - ${f}`).join("\n") + "\n");
  }
  process.exitCode = result.ok ? 0 : 1;
}

function inferNetworkFromPath(p) {
  const parts = p.replace(/\\/g, "/").split("/");
  for (const known of ["meta", "google", "tiktok", "unity", "applovin", "mraid", "preview"]) {
    if (parts.includes(known)) return known;
  }
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.fixture) {
    await runFixture(args);
    return;
  }

  const distAd = path.resolve(args.dist);
  if (!existsSync(distAd)) {
    process.stderr.write(`[audit-playable] FAILED: dist dir not found: ${distAd}\n`);
    process.exitCode = 1;
    return;
  }

  const entries = await readdir(distAd, { withFileTypes: true });
  const networks = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (existsSync(path.join(distAd, e.name, "index.html"))) networks.push(e.name);
  }
  networks.sort();

  const results = [];
  for (const network of networks) {
    results.push(await auditNetwork(distAd, network));
  }

  for (const r of results) printChecks(r);

  const ok = results.length > 0 && results.every((r) => r.pass);
  const report = {
    generatedAt: new Date().toISOString(),
    ok,
    pass: ok,
    dist: path.relative(ROOT, distAd) || distAd,
    limits: { ...SIZE },
    allowlist: { scriptSrc: [...SCRIPT_SRC_ALLOWLIST], namespaces: [...NAMESPACE_ALLOWLIST] },
    networks: results.map((r) => ({
      network: r.network,
      key: r.key,
      pass: r.pass,
      ok: r.ok,
      bytes: r.bytes,
      bytesHtml: r.bytesHtml,
      zipBytes: r.zipBytes,
      zipFileCount: r.zipFileCount,
      checks: r.checks,
      failures: r.failures,
    })),
    summary: {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
    },
  };

  const outPath = path.resolve(args.out ?? path.join(distAd, "report.json"));
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  process.stdout.write(`\n=== audit summary ===\n`);
  process.stdout.write(`networks: ${report.summary.passed}/${report.summary.total} passed\n`);
  process.stdout.write(`report: ${outPath}\n`);
  for (const r of results) {
    process.stdout.write(
      `  ${r.network.padEnd(10)} ${r.pass ? "PASS" : "FAIL"} html=${r.bytesHtml} B${r.zipBytes != null ? ` zip=${r.zipBytes} B files=${r.zipFileCount}` : ""}\n`,
    );
    for (const f of r.failures) process.stdout.write(`      - ${f}\n`);
  }

  if (networks.length === 0) {
    process.stdout.write(
      `\n[audit-playable] FAILED: no dist/ad/<network>/index.html found under ${distAd}\n`,
    );
    process.exitCode = 1;
    return;
  }
  process.exitCode = ok ? 0 : 1;
}

// Run as CLI only when invoked directly; importing `auditHtml` must not trigger main().
function isMainModule() {
  const argv1 = process.argv[1];
  if (!argv1) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(argv1)).href;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main().catch((error) => {
    process.stderr.write(`\n[audit-playable] FAILED: ${error?.message ?? error}\n`);
    if (error?.stack) process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  });
}
