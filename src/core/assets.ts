import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

let carModel: Promise<GLTF> | undefined;

function embeddedModel(): Uint8Array | undefined {
  const element = document.getElementById("ad-car-data");
  const text = element?.textContent?.trim();
  if (!text) {
    return undefined;
  }
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function isGlb(buffer: ArrayBuffer): boolean {
  return buffer.byteLength >= 12 && new DataView(buffer).getUint32(0, true) === 0x46546c67;
}

async function loadCarBuffer(): Promise<ArrayBuffer> {
  const embedded = embeddedModel();
  if (embedded) {
    const buffer = embedded.buffer.slice(
      embedded.byteOffset,
      embedded.byteOffset + embedded.byteLength,
    ) as ArrayBuffer;
    if (!isGlb(buffer)) {
      throw new Error("Embedded car model is not a GLB.");
    }
    return buffer;
  }
  const candidates = [
    new URL("models/coupe-game.glb", document.baseURI),
    new URL("../models/coupe-game.glb", document.baseURI),
  ];
  for (const url of candidates) {
    const response = await fetch(url);
    if (!response.ok) {
      continue;
    }
    const buffer = await response.arrayBuffer();
    if (isGlb(buffer)) {
      return buffer;
    }
  }
  throw new Error("Car model failed to load.");
}

export function loadCarModel(): Promise<GLTF> {
  carModel ??= loadCarBuffer().then((buffer) => new GLTFLoader().parseAsync(buffer, ""));
  return carModel;
}

export function clearCarModelCache(): void {
  carModel = undefined;
}
