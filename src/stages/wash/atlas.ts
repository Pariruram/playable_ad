import { BufferGeometry, DataTexture, Float32BufferAttribute, Triangle, Vector3 } from "three";
import type { BufferAttribute, InterleavedBufferAttribute } from "three";

interface Face {
  a: number[][];
  v: number[][];
  det: number;
  area: number;
  pad: number[];
  pixels: number;
}

export interface Seam {
  point: number[];
  a: number[];
  b: number[];
}

export interface Atlas {
  unwrap: BufferGeometry;
  coverage: DataTexture;
  seams: Seam[];
  triangles: number;
  occupied: number;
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

// Raster coverage represents actual local-space surface area, not area in the UV image.
export function buildAtlas(
  geometry: BufferGeometry,
  channel: "uv" | "uv1",
  size: number,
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
  const physicalEdges = new Map<string, Array<[number, number]>>();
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
    const face: Face = { a, v, det, area, pad: [pad, pad, pad], pixels: 0 };
    const id = faces.push(face) - 1;
    for (let j = 0; j < 3; j++) {
      const next = (j + 1) % 3;
      add(
        uvEdges,
        edgeKey(key([...a[j], ...v[j]]), key([...a[next], ...v[next]])),
        [id, j],
      );
      add(physicalEdges, edgeKey(key(v[j]), key(v[next])), [id, j]);
    }
  }

  for (const entries of uvEdges.values()) {
    if (entries.length === 2) {
      for (const [id, j] of entries) {
        faces[id].pad[j] = 0;
      }
    }
  }

  const claims = new Int32Array(size * size);
  claims.fill(-1);
  const strict = new Uint8Array(claims.length);
  const positions: number[] = [];
  const drawUV: number[] = [];

  for (const [id, face] of faces.entries()) {
    const { a, v, det } = face;
    const sign = Math.sign(det);
    const min = (axis: number) => Math.max(0, Math.floor(Math.min(...a.map((point) => point[axis]))));
    const max = (axis: number) => Math.min(size - 1, Math.ceil(Math.max(...a.map((point) => point[axis]))));
    for (let y = min(1); y <= max(1); y++) {
      for (let x = min(0); x <= max(0); x++) {
        const q = [x + 0.5, y + 0.5];
        const d = a.map((u, j) => sign * cross(u, a[(j + 1) % 3], q));
        if (d.some((value) => value < -1e-7)) {
          continue;
        }
        const loc = y * size + x;
        const inner = d.every((value) => value > 1e-7);
        if (claims[loc] >= 0) {
          if (strict[loc] && inner) {
            throw new Error(`Overlapping UV triangles at texel ${x},${y}.`);
          }
          if (!inner || strict[loc]) {
            continue;
          }
          faces[claims[loc]].pixels--;
        }
        claims[loc] = id;
        strict[loc] = inner ? 1 : 0;
        face.pixels++;
      }
    }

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

  if (!faces.length || !claims.some((value) => value >= 0)) {
    throw new Error("Empty UV coverage.");
  }
  if (!allowSubtexel && faces.some((face) => !face.pixels)) {
    throw new Error("Some UV triangles have no covered texels; repack or increase atlas resolution.");
  }

  const maxDensity = faces.reduce(
    (max, face) => (face.pixels ? Math.max(max, face.area / face.pixels) : max),
    0,
  );
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < claims.length; i++) {
    if (claims[i] < 0) {
      continue;
    }
    const face = faces[claims[i]];
    const weight = Math.round(65535 * (face.area / face.pixels) / maxDensity);
    bytes[i * 4] = weight >> 8;
    bytes[i * 4 + 1] = weight & 255;
    bytes[i * 4 + 3] = 255;
  }
  const coverage = new DataTexture(bytes, size, size);
  coverage.needsUpdate = true;

  const unwrap = new BufferGeometry();
  unwrap.setAttribute("position", new Float32BufferAttribute(positions, 3));
  unwrap.setAttribute("uv", new Float32BufferAttribute(drawUV, 2));
  const seams: Seam[] = [];
  for (const refs of physicalEdges.values()) {
    if (refs.length !== 2) {
      continue;
    }
    const [[i, j], [k, l]] = refs;
    const mid = (face: Face, edge: number): number[] =>
      face.a[edge].map((x, c) => (x + face.a[(edge + 1) % 3][c]) * 0.5 / size);
    const a = mid(faces[i], j);
    const b = mid(faces[k], l);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) {
      continue;
    }
    const face = faces[i];
    const point = face.v[j].map((x, c) => (x + face.v[(j + 1) % 3][c]) * 0.5);
    seams.push({ point, a, b });
  }

  return {
    unwrap,
    coverage,
    seams,
    triangles: faces.length,
    occupied: claims.reduce((count, value) => count + (value >= 0 ? 1 : 0), 0),
  };
}
