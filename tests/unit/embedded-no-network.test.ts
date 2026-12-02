import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearCarModelCache, loadCarModel } from "../../src/core/assets";

const glb = readFileSync("public/models/coupe-game.glb");

function stubEmbeddedCar(): void {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 1, height: 1, close: () => undefined }),
  );
  vi.stubGlobal("document", {
    getElementById: (id: string) =>
      id === "ad-car-data" ? { textContent: glb.toString("base64") } : null,
    baseURI: "http://localhost/",
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearCarModelCache();
});

function urlOf(input: unknown): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  if (input && typeof input === "object" && "url" in input)
    return String((input as { url: unknown }).url);
  return String(input);
}

const IN_MEMORY = /^(blob:|data:)/;

/**
 * `#ad-car-data` embedded GLB must load with **zero network requests**.
 * App-level network fallback must not run; any three.js `fetch` is only ever
 * issued against in-memory `blob:`/`data:` URLs for in-GLB textures.
 */
describe("embedded #ad-car-data", () => {
  it("loads the GLB with no external/network fetch", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    stubEmbeddedCar();

    const gltf = await loadCarModel();

    expect(gltf.scene.getObjectByName("body")).toBeTruthy();

    const urls = spy.mock.calls.map((args) => urlOf(args[0]));
    // No app-level network fallback, no external request.
    expect(urls.some((u) => /models\/|coupe-game\.glb/.test(u))).toBe(false);
    expect(urls.some((u) => /^https?:\/\//.test(u) || u.startsWith("//"))).toBe(false);
    // Any remaining fetch is only in-memory blob:/data:.
    expect(urls.every((u) => IN_MEMORY.test(u))).toBe(true);
  });
});
