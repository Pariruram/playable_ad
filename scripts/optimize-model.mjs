/**
 * Reproducible optimization of the runtime coupe GLB.
 *
 * Input/output default to public/models/coupe-game.glb. The source model in
 * art/source/coupe.glb is never touched; it remains the input of
 * scripts/prepare-coupe.py.
 *
 * Usage:
 *   node scripts/optimize-model.mjs [--input <glb>] [--output <glb>] [--check]
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { NodeIO, PropertyType } from "@gltf-transform/core";
import { KHRMeshQuantization } from "@gltf-transform/extensions";
import {
  dedup,
  listTextureSlots,
  prune,
  quantize,
  textureCompress,
} from "@gltf-transform/functions";
import sharp from "sharp";

const BUDGET_BYTES = 800 * 1024;
const DEFAULT_MODEL = "public/models/coupe-game.glb";

const NODE_NAMES = [
  "body",
  "tire_front_l",
  "rim_front_l",
  "tire_rear_l",
  "rim_rear_l",
  "tire_front_r",
  "rim_front_r",
  "tire_rear_r",
  "rim_rear_r",
];
const TIRE_NAMES = NODE_NAMES.filter((name) => name.startsWith("tire_"));

// NORMAL and TEXCOORD_* only. Quantizing POSITION would require a corrective
// node matrix, which src/entities/car.ts does not copy when it re-parents the
// wheels and edits the body positions in place.
const ATTRIBUTE_PATTERN = /^(NORMAL|TEXCOORD_\d+)$/;

const TEXTURE_TARGETS = [
  { slot: "baseColorTexture", size: 1024, format: "jpeg", quality: 84, chromaSubsampling: "4:2:0" },
  {
    slot: "metallicRoughnessTexture",
    size: 512,
    format: "jpeg",
    quality: 82,
    chromaSubsampling: "4:4:4",
  },
  { slot: "normalTexture", size: 512, format: "jpeg", quality: 92, chromaSubsampling: "4:4:4" },
];

function log(message) {
  process.stdout.write(`${message}\n`);
}

function parseArgs(argv) {
  const args = { input: DEFAULT_MODEL, output: DEFAULT_MODEL, check: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--check") {
      args.check = true;
    } else if (arg === "--input" || arg === "--output") {
      const value = argv[++index];
      if (!value) throw new Error(`Missing value for ${arg}.`);
      args[arg.slice(2)] = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function createIO() {
  return new NodeIO().registerExtensions([KHRMeshQuantization]);
}

function textureBySlot(document, slot) {
  return (
    document
      .getRoot()
      .listTextures()
      .find((texture) => listTextureSlots(texture).includes(slot)) ?? null
  );
}

function textureInfo(texture) {
  const data = texture?.getImage();
  const size = texture?.getSize();
  if (!data || !size) return null;
  return { width: size[0], height: size[1], mime: texture.getMimeType(), bytes: data.byteLength };
}

async function compressSlot(document, target) {
  const texture = textureBySlot(document, target.slot);
  if (!texture) throw new Error(`Missing texture for slot ${target.slot}.`);

  const before = textureInfo(texture);
  if (
    before &&
    before.width === target.size &&
    before.height === target.size &&
    before.mime === `image/${target.format}`
  ) {
    log(`  ${target.slot}: already ${target.size}x${target.size} ${target.format}, skipped`);
    return;
  }

  await document.transform(
    textureCompress({
      encoder: sharp,
      slots: new RegExp(`^${target.slot}$`),
      targetFormat: target.format,
      resize: [target.size, target.size],
      quality: target.quality,
      chromaSubsampling: target.chromaSubsampling,
    }),
  );
}

function glbJson(bytes) {
  if (bytes.toString("utf8", 0, 4) !== "glTF") throw new Error("Output is not a GLB.");
  const length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.toString("utf8", 20, 20 + length));
}

/** Checks everything the runtime relies on; throws on the first violation. */
function verify(document, bytes) {
  const json = glbJson(bytes);
  const size = bytes.byteLength;
  const root = document.getRoot();
  const nodes = root.listNodes();
  const names = nodes.map((node) => node.getName());
  const missing = NODE_NAMES.filter((name) => !names.includes(name));
  if (missing.length) throw new Error(`Missing nodes: ${missing.join(", ")}.`);
  if (names.length !== NODE_NAMES.length || new Set(names).size !== names.length) {
    throw new Error(`Unexpected node set: ${names.join(", ")}.`);
  }

  for (const name of TIRE_NAMES) {
    const extras = nodes.find((node) => node.getName() === name).getExtras();
    if (!Array.isArray(extras.center) || extras.center.length !== 3)
      throw new Error(`${name}: bad center.`);
    if (typeof extras.radius !== "number") throw new Error(`${name}: bad radius.`);
    if (typeof extras.outerX !== "number") throw new Error(`${name}: bad outerX.`);
  }

  const body = nodes.find((node) => node.getName() === "body");
  const bodyPrim = body.getMesh()?.listPrimitives()[0];
  const uv1 = bodyPrim?.getAttribute("TEXCOORD_1");
  if (!uv1) throw new Error("body: missing TEXCOORD_1.");
  if (uv1.getCount() !== bodyPrim.getAttribute("POSITION").getCount()) {
    throw new Error("body: TEXCOORD_1 count differs from POSITION.");
  }

  const materials = root.listMaterials();
  if (materials.length !== 1) throw new Error(`Expected one material, found ${materials.length}.`);

  const textures = root.listTextures();
  if (textures.length !== 3) throw new Error(`Expected three textures, found ${textures.length}.`);
  for (const texture of textures) {
    if (texture.getURI() || !texture.getImage()) {
      throw new Error(`Texture "${texture.getName()}" is not embedded.`);
    }
  }
  if (!json.images || json.images.length !== 3) throw new Error("Expected three embedded images.");
  for (const image of json.images) {
    if (image.uri !== undefined || image.bufferView === undefined) {
      throw new Error(`Image is not embedded: ${JSON.stringify(image)}.`);
    }
  }
  if (json.buffers?.some((buffer) => buffer.uri !== undefined)) {
    throw new Error("External buffer URI found.");
  }

  if (size > BUDGET_BYTES) throw new Error(`GLB is ${size} B, over the ${BUDGET_BYTES} B budget.`);
  return {
    nodes: names,
    uv1Count: uv1.getCount(),
    materials: materials.length,
    textures: textures.length,
  };
}

function report(document, bytes) {
  log(`  file: ${bytes} B (${(bytes / 1024).toFixed(1)} KB)`);
  for (const target of TEXTURE_TARGETS) {
    const info = textureInfo(textureBySlot(document, target.slot));
    log(`  ${target.slot}: ${info.width}x${info.height} ${info.mime} ${info.bytes} B`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const input = resolve(args.input);
  const output = resolve(args.output);
  const io = createIO();

  const beforeBytes = (await readFile(input)).byteLength;
  log(`input: ${input} (${beforeBytes} B)`);

  let document = await io.read(input);
  if (!args.check) {
    for (const target of TEXTURE_TARGETS) await compressSlot(document, target);

    await document.transform(
      prune({
        propertyTypes: [PropertyType.ACCESSOR, PropertyType.MATERIAL, PropertyType.TEXTURE],
        keepAttributes: true,
        keepExtras: true,
        keepLeaves: true,
        keepSolidTextures: true,
      }),
    );
    await document.transform(
      dedup({
        propertyTypes: [PropertyType.ACCESSOR, PropertyType.MATERIAL],
        keepUniqueNames: true,
      }),
    );
    await document.transform(
      quantize({
        pattern: ATTRIBUTE_PATTERN,
        quantizeNormal: 10,
        quantizeTexcoord: 12,
      }),
    );
    // glTF-Transform only declares KHR_mesh_quantization when POSITION is
    // quantized; NORMAL/TEXCOORD quantization still needs the declaration.
    document.createExtension(KHRMeshQuantization).setRequired(true);

    const optimized = await io.writeBinary(document);
    await writeFile(output, optimized);
    document = await io.read(output);
  }

  const outputBytes = await readFile(output);
  log("output:");
  report(document, outputBytes.byteLength);
  const details = verify(document, outputBytes);
  log(
    `verified: ${details.nodes.length} nodes, uv1 ${details.uv1Count} verts, ${details.materials} material, ${details.textures} embedded textures`,
  );
  log(
    `result: ${beforeBytes} B -> ${outputBytes.byteLength} B (${(100 - (outputBytes.byteLength / beforeBytes) * 100).toFixed(1)}% smaller)`,
  );
}

main().catch((error) => {
  process.stderr.write(`optimize-model: ${error.message}\n`);
  process.exitCode = 1;
});
