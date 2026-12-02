import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const MODELS = resolve("public", "models");

interface RawImage {
  data: Buffer;
  width: number;
  height: number;
  channels: number;
}

async function rawRgba(path: string): Promise<RawImage> {
  const { data, info } = await sharp(path)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

/**
 * T5.1 hard stop: lossless WebP must preserve coverage semantics exactly.
 * `public/models/coupe-atlas.webp` (written by scripts/bake-atlas.py, Pillow
 * `lossless=True`) must decode to byte-identical RGBA as `coupe-atlas.png`:
 * packed16 area weight in R/G, alpha 255 only for claimed texels.
 */
describe("wash atlas PNG <-> lossless WebP", () => {
  it("WebP is pixel-identical to the PNG coverage", async () => {
    const png = await rawRgba(resolve(MODELS, "coupe-atlas.png"));
    const webp = await rawRgba(resolve(MODELS, "coupe-atlas.webp"));

    expect(webp.width).toBe(png.width);
    expect(webp.height).toBe(png.height);
    expect(webp.channels).toBe(png.channels);
    expect(png.width).toBe(512);
    expect(png.height).toBe(512);
    expect(png.channels).toBe(4);
    expect(webp.data.equals(png.data)).toBe(true);
  });

  it("claimed texels keep packed16 RG + opaque alpha; empty texels stay zero", async () => {
    const png = await rawRgba(resolve(MODELS, "coupe-atlas.png"));
    const webp = await rawRgba(resolve(MODELS, "coupe-atlas.webp"));
    for (const img of [png, webp]) {
      const violations: string[] = [];
      for (let i = 0; i + 3 < img.data.length; i += 4) {
        const a = img.data[i + 3];
        if (a !== 255 && (a !== 0 || img.data[i] !== 0 || img.data[i + 1] !== 0)) {
          violations.push(`${i / 4}:a=${a},r=${img.data[i]},g=${img.data[i + 1]}`);
          if (violations.length >= 10) {
            break;
          }
        }
      }
      expect(violations).toEqual([]);
    }
  });
});
