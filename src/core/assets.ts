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

async function loadCarBuffer(): Promise<ArrayBuffer> {
  const embedded = embeddedModel();
  if (embedded) {
    return embedded.buffer.slice(
      embedded.byteOffset,
      embedded.byteOffset + embedded.byteLength,
    ) as ArrayBuffer;
  }
  const response = await fetch(new URL("models/coupe-game.glb", document.baseURI));
  if (!response.ok) {
    throw new Error(`Car model failed: ${response.status}`);
  }
  return response.arrayBuffer();
}

export function loadCarModel(): Promise<GLTF> {
  carModel ??= loadCarBuffer().then((buffer) => new GLTFLoader().parseAsync(buffer, ""));
  return carModel;
}

export function clearCarModelCache(): void {
  carModel = undefined;
}
