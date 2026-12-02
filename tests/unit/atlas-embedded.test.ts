import { NearestFilter, NoColorSpace, Texture, TextureLoader } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ATLAS_DATA_ID,
  atlasDataUriFromElement,
  loadAtlasCoverage,
} from "../../src/stages/wash/atlas";

describe("atlasDataUriFromElement (#ad-atlas-data)", () => {
  it("returns undefined for missing / empty elements", () => {
    expect(atlasDataUriFromElement(null)).toBeUndefined();
    expect(
      atlasDataUriFromElement({ textContent: null, getAttribute: () => null }),
    ).toBeUndefined();
    expect(
      atlasDataUriFromElement({ textContent: "   \n ", getAttribute: () => null }),
    ).toBeUndefined();
  });

  it("defaults to image/png and strips whitespace from base64", () => {
    const uri = atlasDataUriFromElement({ textContent: "AA AA\nBB\n", getAttribute: () => null });
    expect(uri).toBe("data:image/png;base64,AAAABB");
  });

  it("honors data-mime=image/webp", () => {
    const uri = atlasDataUriFromElement({
      textContent: "QUJD",
      getAttribute: (name) => (name === "data-mime" ? "image/webp" : null),
    });
    expect(uri).toBe("data:image/webp;base64,QUJD");
  });

  it("honors explicit data-mime=image/png", () => {
    const uri = atlasDataUriFromElement({
      textContent: "QUJD",
      getAttribute: (name) => (name === "data-mime" ? "image/png" : null),
    });
    expect(uri).toBe("data:image/png;base64,QUJD");
  });
});

describe("loadAtlasCoverage embedded path", () => {
  let loadAsync: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    loadAsync = vi.fn().mockResolvedValue(new Texture());
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(loadAsync as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("prefers #ad-atlas-data data URI with raw coverage settings", async () => {
    vi.stubGlobal("document", {
      getElementById: (id: string) =>
        id === ATLAS_DATA_ID
          ? {
              textContent: "QUJD",
              getAttribute: (n: string) => (n === "data-mime" ? "image/webp" : null),
            }
          : null,
      baseURI: "http://localhost/",
    });

    const coverage = await loadAtlasCoverage();

    expect(loadAsync).toHaveBeenCalledTimes(1);
    expect(loadAsync).toHaveBeenCalledWith("data:image/webp;base64,QUJD");
    expect(coverage.flipY).toBe(false);
    expect(coverage.colorSpace).toBe(NoColorSpace);
    expect(coverage.minFilter).toBe(NearestFilter);
    expect(coverage.magFilter).toBe(NearestFilter);
    expect(coverage.generateMipmaps).toBe(false);
  });
});
