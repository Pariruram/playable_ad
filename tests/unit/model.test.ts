/**
 * T4.2 — Runtime validation for the optimized GLB `public/models/coupe-game.glb`.
 *
 * Two layers, both deterministic, Node-only, and network-free (no browser, no GPU):
 *
 * 1. Raw container parse with `node:fs`. We verify the GLB container (magic/version,
 *    JSON + BIN chunks) and every invariant the runtime relies on: the nine node names,
 *    `TEXCOORD_1`/`uv1` on `body` matching its `POSITION` count, tire `extras`, one
 *    material, three embedded images, no external URIs, no meshopt extension, the
 *    triangle budget, and the byte-size budget.
 *
 * 2. Runtime load check: three r187 `GLTFLoader.parseAsync` on the same bytes, plus
 *    `createHero` (src/entities/car.ts) end-to-end.
 *
 *    Node has no DOM, so we stub ONLY the browser image hooks GLTFLoader probes for:
 *      - `globalThis.self`              (GLTFLoader reads `self.URL` / `self.webkitURL`)
 *      - `globalThis.createImageBitmap` (presence selects ImageBitmapLoader; we return a
 *                                        1x1 dummy because nothing is uploaded to a GPU
 *                                        in this check — rendering is covered by dev smoke)
 *    Embedded images are fetched as `blob:` URLs via Node 22's `URL.createObjectURL` +
 *    `fetch`, which work unchanged. `KHR_mesh_quantization` (the only extension this asset
 *    uses) is handled natively by GLTFLoader with no extra decoder; no `MeshoptDecoder`.
 *
 *    `createHero` reads `document.getElementById("ad-car-data")`; we feed it the GLB as an
 *    embedded base64 payload so it never touches `fetch`/network, and stub `document`.
 *
 * Limitation: a real `ImageBitmap` decode and GPU texture upload require a browser/WebGL
 * context. This check verifies parse + scene structure only; visual output is covered by
 * the dev smoke test. If a Node environment lacked `URL.createObjectURL`, the runtime
 * check would need a browser (documented here) and we'd rely on dev smoke evidence.
 */
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Mesh, Scene, Texture } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createHero } from "../../src/entities/car";
import { clearCarModelCache } from "../../src/core/assets";
import { buildAtlas } from "../../src/stages/wash/atlas";

const GLB_PATH = fileURLToPath(new URL("../../public/models/coupe-game.glb", import.meta.url));

/** Size budget from plan.md §5 / task.md (GLB raw ≤ 800 KB). 819,200 B = 800 KiB. */
const MAX_GLB_BYTES = 819_200;
/** Triangle budget target for this asset; total across all mesh primitives. */
const EXPECTED_TRIANGLES = 12_601;

const BODY_NODE = "body";
const TIRE_NODES = ["tire_front_l", "tire_rear_l", "tire_front_r", "tire_rear_r"] as const;
const RIM_NODES = ["rim_front_l", "rim_rear_l", "rim_front_r", "rim_rear_r"] as const;
/** Exactly these nine nodes, nothing more, nothing less. */
const EXPECTED_NODE_NAMES = [BODY_NODE, ...TIRE_NODES, ...RIM_NODES];

const GLB_MAGIC = 0x4654_6c67; // "glTF"
const GLB_VERSION = 2;
const CHUNK_TYPE_JSON = 0x4e4f_534a; // "JSON"
const CHUNK_TYPE_BIN = 0x004e_4942; // "BIN\0"
const MODE_TRIANGLES = 4; // glTF primitive mode 4 (TRIANGLES); default when `mode` is absent.

// --- minimal glTF 2.0 typings (only what we read) -------------------------------

interface GltfAccessor {
  count: number;
  type: string;
  componentType: number;
}

interface GltfAttributes {
  POSITION?: number;
  NORMAL?: number;
  TEXCOORD_0?: number;
  TEXCOORD_1?: number;
  [key: string]: number | undefined;
}

interface GltfPrimitive {
  attributes: GltfAttributes;
  indices?: number;
  material?: number;
  mode?: number;
}

interface GltfMesh {
  name?: string;
  primitives: GltfPrimitive[];
}

interface GltfNode {
  name?: string;
  mesh?: number;
  extras?: Record<string, unknown>;
}

interface GltfImage {
  uri?: string;
  bufferView?: number;
  mimeType?: string;
}

interface GltfBufferView {
  extensions?: Record<string, unknown>;
}

interface GltfJson {
  asset?: { version?: string };
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  materials?: unknown[];
  images?: GltfImage[];
  textures?: Array<{ uri?: string }>;
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
  buffers?: Array<{ byteLength: number; uri?: string }>;
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}

interface Glb {
  json: GltfJson;
  bin: Buffer | undefined;
}

// --- GLB container parsing ------------------------------------------------------

function parseGlb(buffer: Buffer): Glb {
  if (buffer.byteLength < 12) throw new Error("GLB too small for a header.");
  if (buffer.readUInt32LE(0) !== GLB_MAGIC) throw new Error("Bad GLB magic.");
  if (buffer.readUInt32LE(4) !== GLB_VERSION) throw new Error("Unsupported GLB version.");
  // `readUInt32LE(8)` is the declared total length; we tolerate trailing padding but
  // require it to match the actual file size for a well-formed asset.
  const declaredLength = buffer.readUInt32LE(8);
  if (declaredLength !== buffer.byteLength) throw new Error("GLB length field != file size.");

  let offset = 12;
  let json: GltfJson | undefined;
  let bin: Buffer | undefined;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const data = buffer.subarray(dataStart, dataStart + chunkLength);
    if (chunkType === CHUNK_TYPE_JSON) {
      json = JSON.parse(data.toString("utf8")) as GltfJson;
    } else if (chunkType === CHUNK_TYPE_BIN) {
      bin = data;
    }
    offset = dataStart + chunkLength;
  }
  if (!json) throw new Error("GLB missing JSON chunk.");
  return { json, bin };
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
}

// --- derived views --------------------------------------------------------------

const glb = readFileSync(GLB_PATH);
const { json, bin } = parseGlb(glb);
const accessors = json.accessors ?? [];
const meshes = json.meshes ?? [];
const nodes = json.nodes ?? [];

function nodeByName(name: string): GltfNode | undefined {
  return nodes.find((node) => node.name === name);
}

function totalTriangles(): number {
  let triangles = 0;
  for (const mesh of meshes) {
    for (const primitive of mesh.primitives ?? []) {
      if ((primitive.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) continue;
      if (primitive.indices !== undefined) {
        const indexCount = accessors[primitive.indices]?.count ?? 0;
        triangles += indexCount / 3;
      } else {
        const positionIndex = primitive.attributes.POSITION;
        const positionCount =
          positionIndex === undefined ? 0 : (accessors[positionIndex]?.count ?? 0);
        triangles += positionCount / 3;
      }
    }
  }
  return triangles;
}

function hasMeshopt(): boolean {
  // `EXT_meshopt_compression` / `KHR_meshopt_compression`, top-level or per-bufferView.
  return JSON.stringify(json).toLowerCase().includes("meshopt");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Minimal shape shared by BufferAttribute and InterleavedBufferAttribute for reading components. */
interface ReadableAttribute {
  count: number;
  itemSize: number;
  getComponent(index: number, component: number): number;
}

/** Assert every component of every element is a real finite number (no NaN, no ±Infinity). */
function expectAttributeFinite(attr: ReadableAttribute, label: string): void {
  expect(attr.count, `${label} count`).toBeGreaterThan(0);
  for (let index = 0; index < attr.count; index++) {
    for (let component = 0; component < attr.itemSize; component++) {
      const value = attr.getComponent(index, component);
      expect(Number.isNaN(value), `${label}[${index}].${component} is NaN`).toBe(false);
      expect(Number.isFinite(value), `${label}[${index}].${component} = ${value}`).toBe(true);
    }
  }
}

/** Stub Node DOM hooks + feed the GLB as embedded base64; no fetch/network, no real DOM. */
function stubNodeHeroDom(): void {
  stubNodeImageLoading();
  vi.stubGlobal("document", {
    getElementById: (id: string) =>
      id === "ad-car-data" ? { textContent: glb.toString("base64") } : null,
    baseURI: "http://localhost/",
  });
  clearCarModelCache();
}

// --- Node DOM stubs for the runtime load check ----------------------------------

function stubNodeImageLoading(): void {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 1, height: 1, close: () => undefined }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearCarModelCache();
});

// --- tests ----------------------------------------------------------------------

describe("coupe-game.glb — raw GLB (node:fs)", () => {
  it("is a well-formed GLB 2.0 container with a JSON + BIN chunk", () => {
    expect(glb.readUInt32LE(0)).toBe(GLB_MAGIC);
    expect(glb.readUInt32LE(4)).toBe(GLB_VERSION);
    expect(json.asset?.version).toBe("2.0");
    expect(bin).toBeDefined();
    // The single embedded buffer's declared length fits inside the BIN chunk.
    const declaredBuffer = (json.buffers ?? [])[0]?.byteLength ?? 0;
    expect(bin?.byteLength ?? 0).toBeGreaterThanOrEqual(declaredBuffer);
  });

  it("size ≤ 819,200 bytes", () => {
    const size = statSync(GLB_PATH).size;
    expect(size).toBe(glb.byteLength);
    expect(size).toBeLessThanOrEqual(MAX_GLB_BYTES);
  });

  it("has exactly the nine expected node names", () => {
    const names = nodes.map((node) => node.name ?? "");
    expect(names).toHaveLength(EXPECTED_NODE_NAMES.length);
    expect(new Set(names).size).toBe(names.length); // no duplicates
    expect([...names].sort()).toEqual([...EXPECTED_NODE_NAMES].sort());
  });

  it("body has TEXCOORD_1 (uv1) with count equal to body POSITION count", () => {
    const body = nodeByName(BODY_NODE);
    expect(body).toBeDefined();
    const meshIndex = body?.mesh;
    expect(meshIndex).toBeTypeOf("number");
    const bodyMesh = meshes[meshIndex ?? -1];
    expect(bodyMesh).toBeDefined();
    expect((bodyMesh?.primitives ?? []).length).toBeGreaterThan(0);
    for (const primitive of bodyMesh?.primitives ?? []) {
      const texcoord1 = primitive.attributes.TEXCOORD_1;
      const position = primitive.attributes.POSITION;
      expect(texcoord1).toBeTypeOf("number");
      expect(position).toBeTypeOf("number");
      const uv1Count = texcoord1 === undefined ? -1 : (accessors[texcoord1]?.count ?? -1);
      const positionCount = position === undefined ? -1 : (accessors[position]?.count ?? -1);
      expect(uv1Count).toBeGreaterThan(0);
      expect(uv1Count).toBe(positionCount);
    }
  });

  it("each tire has extras.center (3 numbers), extras.radius, extras.outerX", () => {
    for (const tire of TIRE_NODES) {
      const node = nodeByName(tire);
      expect(node, `missing node ${tire}`).toBeDefined();
      const extras = node?.extras ?? {};
      const center = extras.center;
      expect(Array.isArray(center), `${tire}.extras.center`).toBe(true);
      expect((center as unknown[]).length, `${tire}.extras.center length`).toBe(3);
      expect((center as unknown[]).every(isFiniteNumber), `${tire}.extras.center numbers`).toBe(
        true,
      );
      expect(isFiniteNumber(extras.radius), `${tire}.extras.radius`).toBe(true);
      expect(isFiniteNumber(extras.outerX), `${tire}.extras.outerX`).toBe(true);
    }
  });

  it("has exactly one material", () => {
    expect((json.materials ?? []).length).toBe(1);
  });

  it("has three embedded images, no external URIs, no meshopt extension", () => {
    const images = json.images ?? [];
    expect(images.length).toBe(3);
    for (const image of images) {
      expect(image).not.toHaveProperty("uri"); // embedded, no external URI
      expect(image.uri).toBeUndefined();
      expect(image.bufferView).toBeTypeOf("number"); // embedded in the BIN chunk
      expect(image.mimeType).toBeTypeOf("string");
    }
    // No external URIs anywhere relevant.
    for (const buffer of json.buffers ?? []) expect(buffer).not.toHaveProperty("uri");
    for (const texture of json.textures ?? []) expect(texture).not.toHaveProperty("uri");

    // No meshopt compression extension.
    expect(json.extensionsUsed ?? []).not.toContain("EXT_meshopt_compression");
    expect(json.extensionsRequired ?? []).not.toContain("EXT_meshopt_compression");
    expect(hasMeshopt()).toBe(false);
  });

  it("triangle count is 12,601 (total indices/3 across accessors)", () => {
    // Every triangle primitive is indexed; total indices/3 over all meshes.
    for (const mesh of meshes) {
      for (const primitive of mesh.primitives ?? []) {
        expect(primitive.mode ?? MODE_TRIANGLES).toBe(MODE_TRIANGLES);
        if (primitive.indices !== undefined) {
          expect((accessors[primitive.indices]?.count ?? 0) % 3).toBe(0);
        }
      }
    }
    expect(totalTriangles()).toBe(EXPECTED_TRIANGLES);
  });
});

describe("coupe-game.glb — runtime GLTFLoader (Node, no browser)", () => {
  it("GLTFLoader.parseAsync loads it; body + uv1 + wheels + extras + one material", async () => {
    stubNodeImageLoading(); // Node has no DOM; stub only image decode hooks.
    const gltf = await new GLTFLoader().parseAsync(toArrayBuffer(glb), "");
    const root = gltf.scene;

    // Exactly the nine nodes.
    const names: string[] = [];
    root.traverse((object) => {
      if (object.name) names.push(object.name);
    });
    expect([...names].sort()).toEqual([...EXPECTED_NODE_NAMES].sort());

    // body is a Mesh with uv1 matching position count.
    const body = root.getObjectByName(BODY_NODE);
    expect(body).toBeInstanceOf(Mesh);
    const bodyMesh = body as Mesh;
    const uv1 = bodyMesh.geometry.getAttribute("uv1");
    const position = bodyMesh.geometry.getAttribute("position");
    expect(uv1).toBeDefined();
    expect(uv1.count).toBe(position.count);

    // Tires are Meshes carrying extras; rims are Meshes.
    for (const tire of TIRE_NODES) {
      const object = root.getObjectByName(tire);
      expect(object, `missing ${tire}`).toBeInstanceOf(Mesh);
      const userData = object?.userData as Record<string, unknown>;
      expect(Array.isArray(userData.center)).toBe(true);
      expect((userData.center as unknown[]).length).toBe(3);
      expect((userData.center as unknown[]).every(isFiniteNumber)).toBe(true);
      expect(isFiniteNumber(userData.radius)).toBe(true);
      expect(isFiniteNumber(userData.outerX)).toBe(true);
    }
    for (const rim of RIM_NODES) {
      expect(root.getObjectByName(rim), `missing ${rim}`).toBeInstanceOf(Mesh);
    }

    // One shared material.
    expect(Array.isArray(bodyMesh.material) ? bodyMesh.material.length : 1).toBe(1);
  });

  it("createHero finds body + uv1 (and four wheels) in Node", async () => {
    stubNodeImageLoading();
    // Feed the GLB as an embedded base64 payload; no fetch/network, no real DOM.
    vi.stubGlobal("document", {
      getElementById: (id: string) =>
        id === "ad-car-data" ? { textContent: glb.toString("base64") } : null,
      baseURI: "http://localhost/",
    });
    clearCarModelCache();

    const hero = await createHero(new Scene());

    expect(hero.body).toBeInstanceOf(Mesh);
    expect(hero.body.name).toBe(BODY_NODE);
    const uv1 = hero.body.geometry.getAttribute("uv1");
    const position = hero.body.geometry.getAttribute("position");
    expect(uv1).toBeDefined();
    expect(uv1.count).toBe(position.count);

    expect(hero.wheels).toHaveLength(4);
    for (const wheel of hero.wheels) {
      expect(wheel.rim).toBeInstanceOf(Mesh);
      expect(wheel.center.toArray().every(isFiniteNumber)).toBe(true);
      expect(isFiniteNumber(wheel.radius)).toBe(true);
      expect(isFiniteNumber(wheel.outerX)).toBe(true);
    }
  });

  // T4.7 — createHero restores damage through the attribute API (works for
  // BufferAttribute + InterleavedBufferAttribute); no corrupted/non-finite verts.
  it("createHero leaves every body position/normal/uv1 component finite (no NaN/Infinity)", async () => {
    stubNodeHeroDom();

    const hero = await createHero(new Scene());
    const geometry = hero.body.geometry;

    expectAttributeFinite(geometry.getAttribute("position"), "body.position");
    expectAttributeFinite(geometry.getAttribute("normal"), "body.normal");
    expectAttributeFinite(geometry.getAttribute("uv1"), "body.uv1");
  });

  // T4.7 — no NaN vertices reach the wash atlas (the original boundingSphere NaN
  // source). `atlas.unwrap` is produced by the exported `buildAtlas`; no public
  // API change is needed to inspect it.
  it("createHero + buildAtlas produce no NaN atlas.unwrap vertices", async () => {
    stubNodeHeroDom();

    const hero = await createHero(new Scene());
    const { unwrap } = buildAtlas(hero.body.geometry, "uv1", 512, new Texture(), 1.4, true);

    const positions = unwrap.getAttribute("position");
    expect(positions.count).toBeGreaterThan(0);
    for (let index = 0; index < positions.array.length; index++) {
      const value = positions.array[index];
      expect(Number.isNaN(value), `atlas.unwrap[${index}] is NaN`).toBe(false);
      expect(Number.isFinite(value), `atlas.unwrap[${index}] = ${value}`).toBe(true);
    }
  });
});
