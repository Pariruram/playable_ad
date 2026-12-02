import {
  BufferGeometry,
  Float32BufferAttribute,
  NearestFilter,
  NoColorSpace,
  TextureLoader,
  Triangle,
  Vector3,
} from "three";
import type { BufferAttribute, InterleavedBufferAttribute, Texture } from "three";

interface Face {
  a: number[][];
  v: number[][];
  det: number;
  pad: number[];
}

export interface Atlas {
  unwrap: BufferGeometry;
  coverage: Texture;
}

const cross = (a: number[], b: number[], c: number[]): number =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const key = (a: number[]): string => a.map((x) => Math.round(x * 1e6)).join(",");
const edgeKey = (a: string, b: string): string => [a, b].sort().join("|");
const xyz = (a: BufferAttribute | InterleavedBufferAttribute, index: number): number[] => [
  a.getX(index),
  a.getY(index),
  a.getZ(index),
];

/** Element shape read for the embedded atlas payload (kept DOM-free for testing). */
export interface AtlasDataElement {
  textContent: string | null;
  getAttribute(name: string): string | null;
}

export const ATLAS_DATA_ID = "ad-atlas-data";

/**
 * Build a `data:` URI from `#ad-atlas-data`: base64 text (whitespace tolerated),
 * `data-mime` attribute selects the image type (`image/webp`, default `image/png`).
 * Returns `undefined` when the element is absent or empty.
 */
export function atlasDataUriFromElement(element: AtlasDataElement | null): string | undefined {
  const raw = element?.textContent;
  if (!raw) {
    return undefined;
  }
  const base64 = raw.replace(/\s+/g, "");
  if (!base64) {
    return undefined;
  }
  const mime = element?.getAttribute("data-mime")?.trim() || "image/png";
  return `data:${mime};base64,${base64}`;
}

/** Coverage is raw packed16 data: no color space, no filtering, no mipmaps, no flip. */
function applyCoverageSettings(coverage: Texture): Texture {
  coverage.flipY = false;
  coverage.colorSpace = NoColorSpace;
  coverage.minFilter = NearestFilter;
  coverage.magFilter = NearestFilter;
  coverage.generateMipmaps = false;
  coverage.needsUpdate = true;
  return coverage;
}

/** Load the offline-baked coverage (scripts/bake-atlas.py). Packed16 area weights are raw data. */
export async function loadAtlasCoverage(): Promise<Texture> {
  // Embedded single-file payload (`#ad-atlas-data` base64, `data-mime="image/webp"` or PNG default).
  const embedded = atlasDataUriFromElement(document.getElementById(ATLAS_DATA_ID));
  if (embedded) {
    const coverage = await new TextureLoader().loadAsync(embedded);
    return applyCoverageSettings(coverage);
  }
  // PNG/WebP URL fallback — dev server and ZIP packages only; tree-shaken from single-file builds.
  if (import.meta.env.DEV || __AD_PACKAGE__ === "zip") {
    const names = ["coupe-atlas.png", "coupe-atlas.webp"];
    const roots = ["models/", "../models/"];
    const candidates = names.flatMap((name) =>
      roots.map((root) => new URL(root + name, document.baseURI)),
    );
    for (const url of candidates) {
      try {
        const coverage = await new TextureLoader().loadAsync(url.href);
        return applyCoverageSettings(coverage);
      } catch {
        // Try the fallback location / format.
      }
    }
  }
  throw new Error("Failed to load baked wash atlas coverage (coupe-atlas.png / coupe-atlas.webp).");
}

// Coverage is baked offline; only the padded unwrap geometry is generated at runtime.
export function buildAtlas(
  geometry: BufferGeometry,
  channel: "uv" | "uv1",
  size: number,
  coverage: Texture,
  pad = 2,
  allowSubtexel = false,
): Atlas {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute(channel);
  const index = geometry.index;
  if (!position || !uv || uv.count !== position.count || uv.itemSize !== 2) {
    throw new Error(`Missing or invalid ${channel} atlas.`);
  }
  const count = index?.count ?? position.count;
  if (count % 3) {
    throw new Error("Expected triangles.");
  }
  const faces: Face[] = [];
  const uvEdges = new Map<string, Array<[number, number]>>();
  const add = <T>(map: Map<string, T[]>, mapKey: string, value: T): void => {
    const list = map.get(mapKey) ?? [];
    list.push(value);
    map.set(mapKey, list);
  };

  for (let i = 0; i < count; i += 3) {
    const ids = [0, 1, 2].map((offset) => (index ? index.getX(i + offset) : i + offset));
    const a = ids.map((id) => [uv.getX(id) * size, uv.getY(id) * size]);
    const v = ids.map((id) => xyz(position, id));
    const det = cross(a[0], a[1], a[2]);
    const area = new Triangle(
      new Vector3(...(v[0] as [number, number, number])),
      new Vector3(...(v[1] as [number, number, number])),
      new Vector3(...(v[2] as [number, number, number])),
    ).getArea();
    if (area < 1e-12) {
      continue;
    }
    if (!a.flat().every((value) => Number.isFinite(value) && value >= 0 && value <= size)) {
      throw new Error("Invalid UV bounds.");
    }
    if (Math.abs(det) < 1e-9) {
      if (allowSubtexel) {
        continue;
      }
      throw new Error("Degenerate UV triangle.");
    }
    const face: Face = { a, v, det, pad: [pad, pad, pad] };
    const id = faces.push(face) - 1;
    for (let j = 0; j < 3; j++) {
      const next = (j + 1) % 3;
      add(
        uvEdges,
        edgeKey(key([...a[j], ...v[j]]), key([...a[next], ...v[next]])),
        [id, j],
      );
    }
  }

  for (const entries of uvEdges.values()) {
    if (entries.length === 2) {
      for (const [id, j] of entries) {
        faces[id].pad[j] = 0;
      }
    }
  }

  const positions: number[] = [];
  const drawUV: number[] = [];

  for (const face of faces) {
    const { a, v, det } = face;
    const sign = Math.sign(det);

    // Offset only chart borders. Extrapolated barycentrics keep the 3D field continuous up to each border.
    const lines = a.map((q, j) => {
      const r = a[(j + 1) % 3];
      const dx = r[0] - q[0];
      const dy = r[1] - q[1];
      const length = Math.hypot(dx, dy);
      const nx = (-sign * dy) / length;
      const ny = (sign * dx) / length;
      return [nx, ny, nx * q[0] + ny * q[1] - face.pad[j]];
    });
    for (let j = 0; j < 3; j++) {
      const [ax, ay, ac] = lines[(j + 2) % 3];
      const [bx, by, bc] = lines[j];
      const determinant = ax * by - ay * bx;
      let q = [(ac * by - ay * bc) / determinant, (ax * bc - ac * bx) / determinant];
      const dx = q[0] - a[j][0];
      const dy = q[1] - a[j][1];
      const length = Math.hypot(dx, dy);
      if (!Number.isFinite(length)) {
        q = a[j];
      } else if (length > pad * 3.2) {
        q = [a[j][0] + (dx * pad * 3.2) / length, a[j][1] + (dy * pad * 3.2) / length];
      }
      const u = cross(q, a[1], a[2]) / det;
      const w = cross(a[0], q, a[2]) / det;
      const z = 1 - u - w;
      for (let k = 0; k < 3; k++) {
        positions.push(v[0][k] * u + v[1][k] * w + v[2][k] * z);
      }
      drawUV.push(q[0] / size, q[1] / size);
    }
  }

  if (!faces.length) {
    throw new Error("Empty UV coverage.");
  }

  const unwrap = new BufferGeometry();
  unwrap.setAttribute("position", new Float32BufferAttribute(positions, 3));
  unwrap.setAttribute("uv", new Float32BufferAttribute(drawUV, 2));

  return { unwrap, coverage };
}
