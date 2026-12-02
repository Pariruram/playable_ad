import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, Group, Material, Scene } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { box, group, material, mesh } from "./primitives";

export interface Garage {
  set: Group;
  gate: Group;
  shadow: Mesh;
  open(t: number): void;
}

export function makeGarage(scene: Scene): Garage {
  const set = group(scene);
  const fixed = group(set);
  const gate = group(set, 0, 0, -13.2);
  const front = group(set);
  const concrete = material("#101b2b", 0.49, 0.14);
  const wall = material("#102635", 0.87);
  const rib = material("#203b52", 0.55, 0.26);
  const edge = material("#163757", 0.44, 0.29);
  const metal = material("#37566b", 0.52, 0.28);
  const black = material("#111925", 0.72);
  const gold = material("#e8a82d", 0.58);
  const red = material("#af302a", 0.36, 0.11);
  const steel = material("#91b0c4", 0.36, 0.68);
  const lit = (color: string) => new MeshBasicMaterial({ color });
  const ice = lit("#9cefff");
  const warm = lit("#ffd29a");

  function slab(
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    mat: Material = concrete,
  ) {
    return box(fixed, mat, width, height, depth, x, y, z);
  }

  slab(30, 0.17, 29.5, 0, -0.097, 0.25);
  // Overhead steel, siding and shallow floor seams. The bay contains the full camera orbit.
  for (const x of [-14.55, 14.55]) {
    slab(0.2, 7.5, 29, x, 3.75, 0.4, wall);
    for (let z = -13; z < 15; z += 2.55) {
      slab(0.14, 7.5, 0.075, x * 0.986, 3.75, z, rib);
    }
  }
  slab(29.2, 7.5, 0.23, 0, 3.75, 14.72, wall);
  slab(29.2, 0.19, 29.5, 0, 7.55, 0.2, wall);
  for (let x = -13.7; x < 14; x += 2.1) {
    slab(0.095, 7.5, 0.11, x, 3.75, 14.55, rib);
  }
  for (let z = -12; z < 15; z += 4.7) {
    slab(29.3, 0.38, 0.32, 0, 7.23, z, rib);
    for (const x of [-11.2, 11.2]) {
      slab(0.22, 7.5, 0.22, x, 3.6, z, rib);
    }
  }
  const seam = material("#162532", 0.92);
  for (let k = -13; k <= 14; k += 2.6) {
    slab(0.024, 0.003, 28.6, k, 0.002, 0.18, seam);
    slab(28.4, 0.003, 0.024, 0, 0.003, k, seam);
  }
  const line = material("#9fac95", 0.78);
  for (const x of [-2.8, 2.8]) {
    for (let z = -3.3; z < 3.2; z += 1.05) {
      slab(0.085, 0.005, 0.63, x, 0.006, z, line);
    }
  }
  // The only moving piece of architecture is the garage shutter. Its door and surround stay separate.
  box(front, wall, 11.8, 7.5, 0.3, -9, 3.75, -13.45);
  box(front, wall, 11.8, 7.5, 0.3, 9, 3.75, -13.45);
  box(front, wall, 6.3, 3.3, 0.3, 0, 5.83, -13.45);
  for (const x of [-3.15, 3.15]) {
    box(front, edge, 0.24, 4.35, 0.56, x, 2.13, -13.13);
    for (let index = 0; index < 6; index++) {
      const bar = box(front, gold, 0.18, 0.11, 0.02, x, 0.22 + index * 0.23, -12.842);
      bar.rotation.z = Math.PI / 5;
    }
  }
  box(front, edge, 6.57, 0.3, 0.51, 0, 4.22, -13.16);
  box(front, ice, 3.6, 0.086, 0.06, 0, 4.49, -12.96, 0.03);
  for (let index = 0; index < 19; index++) {
    box(gate, index % 3 === 0 ? metal : rib, 6.02, 0.201, 0.168, 0, 0.13 + index * 0.214, 0, 0.024);
  }
  box(gate, black, 6.12, 0.16, 0.22, 0, 0.08, 0.02, 0.04);

  // Fixed workshop furniture seen from both wash views.
  function cabinet(x: number, z: number, turn: number): void {
    const cabinetGroup = group(fixed, x, 0, z);
    cabinetGroup.rotation.y = turn;
    box(cabinetGroup, red, 1.85, 1.02, 0.65, 0, 0.62, 0, 0.05);
    box(cabinetGroup, black, 1.93, 0.105, 0.76, 0, 1.16, 0, 0.035);
    for (let index = 0; index < 5; index++) {
      box(
        cabinetGroup,
        index % 2 ? red : edge,
        1.63,
        0.132,
        0.035,
        0,
        0.3 + 0.168 * index,
        0.337,
        0.023,
      );
      box(cabinetGroup, steel, 1.14, 0.027, 0.04, 0, 0.335 + 0.168 * index, 0.376, 0.011);
    }
    for (const a of [-0.67, 0.67]) {
      for (const b of [-0.21, 0.21]) {
        const tire = mesh(
          cabinetGroup,
          new CylinderGeometry(0.094, 0.094, 0.077, 10),
          black,
          a,
          0.111,
          b,
        );
        tire.rotation.z = Math.PI / 2;
      }
    }
    box(cabinetGroup, metal, 1.8, 1.1, 0.08, 0, 1.79, -0.3);
    for (let index = 0; index < 6; index++) {
      const x = -0.6 + index * 0.24;
      const y = 1.74 + Math.sin(index) * 0.075;
      const tool = box(cabinetGroup, steel, 0.048, 0.45, 0.033, x, y, -0.244, 0.011);
      tool.rotation.z = index % 2 ? 0.11 : -0.09;
      mesh(
        cabinetGroup,
        new TorusGeometry(0.065, 0.014, 6, 12),
        steel,
        x - 0.013,
        y + 0.21,
        -0.217,
      );
    }
  }

  function shelf(x: number, z: number, turn: number): void {
    const shelfGroup = group(fixed, x, 0, z);
    shelfGroup.rotation.y = turn;
    for (const a of [-1.18, 1.18]) {
      for (const b of [-0.35, 0.35]) {
        box(shelfGroup, edge, 0.09, 2.67, 0.09, a, 1.334, b);
      }
    }
    for (const height of [0.21, 0.93, 1.68, 2.44]) {
      box(shelfGroup, metal, 2.46, 0.08, 0.8, 0, height, 0);
    }
    for (let index = 0; index < 4; index++) {
      const a = -0.87 + index * 0.58;
      box(shelfGroup, index % 2 ? edge : gold, 0.44, 0.34, 0.47, a, 0.42, 0.05, 0.04);
      for (let j = 0; j < 3; j++) {
        const tire = mesh(
          shelfGroup,
          new TorusGeometry(0.214, 0.07, 8, 19),
          black,
          a,
          1.014 + 0.137 * j,
          0,
        );
        tire.rotation.x = Math.PI / 2;
      }
      mesh(shelfGroup, new TorusGeometry(0.212, 0.039, 8, 20), steel, a, 2, 0.08);
      box(shelfGroup, steel, 0.038, 0.365, 0.026, a, 2, 0.085, 0.01);
      box(shelfGroup, steel, 0.36, 0.038, 0.026, a, 2, 0.085, 0.01);
    }
  }

  cabinet(-5.5, 5.85, 0.77);
  shelf(-7.21, 7.8, 0.8);
  cabinet(5.55, -5.25, -2.15);
  shelf(7.3, -7, -2.3);

  for (const side of [-1, 1]) {
    slab(4.4, 0.16, 0.12, side * 6, 2.62, side * 14.41, edge);
    slab(4.13, 0.085, 0.13, side * 6, 2.62, side * 14.33, ice);
    slab(0.1, 0.13, 4.1, side * 14.38, 2.8, side * 5.55, edge);
    slab(0.12, 0.072, 3.9, side * 14.32, 2.8, side * 5.55, ice);
  }
  for (const [x, z] of [
    [-6.55, 4.15],
    [6.55, -4.15],
  ]) {
    slab(0.44, 3.8, 0.49, x, 1.9, z, edge);
    slab(0.79, 0.16, 0.79, x, 0.08, z, metal);
    for (let index = 0; index < 7; index++) {
      const bar = box(fixed, gold, 0.33, 0.093, 0.017, x, 0.23 + index * 0.18, z + 0.25);
      bar.rotation.z = 0.45;
    }
  }

  // Strong cyan work lamps and a warm light by each toolbox, from the approved garage palette.
  function fixture(x: number, y: number, z: number, color: MeshBasicMaterial, rotation = 0): void {
    const fixtureGroup = group(fixed, x, y, z);
    fixtureGroup.rotation.y = rotation;
    box(fixtureGroup, edge, 2.82, 0.18, 0.44, 0, 0, 0, 0.07);
    box(fixtureGroup, color, 2.54, 0.105, 0.29, 0, -0.092, 0, 0.047);
  }

  for (const z of [-8.9, -1.4, 8.1]) {
    for (const x of [-5.9, 5.9]) {
      fixture(x, 6.96, z, ice, 0.06 * z);
    }
  }
  fixture(-5.5, 2.47, 5.9, warm, 0.7);
  fixture(5.55, 2.47, -5.26, warm, -2.15);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D is unavailable.");
  }
  const gradient = context.createRadialGradient(64, 64, 1, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,.70)");
  gradient.addColorStop(0.3, "rgba(255,255,255,.27)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const glowMap = new CanvasTexture(canvas);
  const glow = new PlaneGeometry(1, 1);

  function pool(
    x: number,
    z: number,
    color: string,
    width: number,
    depth: number,
    opacity: number,
  ): void {
    const object = mesh(
      set,
      glow,
      new MeshBasicMaterial({
        color,
        map: glowMap,
        transparent: true,
        opacity,
        blending: AdditiveBlending,
        toneMapped: false,
        depthWrite: false,
      }),
      x,
      0.013,
      z,
    );
    object.rotation.x = -Math.PI / 2;
    object.scale.set(width, depth, 1);
    object.matrixAutoUpdate = false;
    object.updateMatrix();
  }

  pool(-3.1, 0.87, "#0e83b7", 4.3, 9, 0.7);
  pool(3.45, -0.4, "#1697c0", 3.5, 10, 0.71);
  pool(-5.5, 5.3, "#dc5717", 3, 4, 0.53);
  pool(5.55, -5, "#d45419", 3, 4, 0.52);

  const shadow = new Mesh(
    new PlaneGeometry(4.9, 6.3),
    new MeshBasicMaterial({
      color: 0x030812,
      map: glowMap,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.017;
  set.add(shadow);

  const lamps = [
    { x: -5.2, y: 2.64, z: 4.5, color: new Color("#ff9a57"), intensity: 31 },
    { x: 5, y: 2.4, z: -4.4, color: new Color("#ff9350"), intensity: 28 },
    { x: 4.7, y: 4.2, z: 5, color: new Color("#2bcaff"), intensity: 64 },
    { x: -4.75, y: 4.1, z: -4.8, color: new Color("#46dcff"), intensity: 55 },
  ];
  const rimColor = new Color("#5edcff");
  const rimDirection = new Vector3(-4, -2, -4).normalize();

  /** Bake the four work lamps + cyan rim into vertex colors; keep only the key/hemi at runtime. */
  function bakeVertexLight(geometry: BufferGeometry): void {
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const colors = new Float32Array(position.count * 3);
    const point = new Vector3();
    const n = new Vector3();
    for (let index = 0; index < position.count; index++) {
      point.fromBufferAttribute(position, index);
      const y = MathUtils.clamp(point.y / 2.4, 0, 1);
      let ao = 0.58 + 0.42 * y;
      if (normal) {
        n.fromBufferAttribute(normal, index);
        if (n.y < -0.15) {
          ao *= 0.72;
        }
      }
      let red = 0;
      let green = 0;
      let blue = 0;
      for (const lamp of lamps) {
        const dx = point.x - lamp.x;
        const dy = point.y - lamp.y;
        const dz = point.z - lamp.z;
        const falloff = lamp.intensity / (90 + 4 * (dx * dx + dy * dy + dz * dz));
        red += lamp.color.r * falloff;
        green += lamp.color.g * falloff;
        blue += lamp.color.b * falloff;
      }
      if (normal) {
        const rim = Math.max(0, n.dot(rimDirection)) * 0.3;
        red += rimColor.r * rim;
        green += rimColor.g * rim;
        blue += rimColor.b * rim;
      }
      colors[index * 3] = Math.min(2.2, ao * (0.62 + red));
      colors[index * 3 + 1] = Math.min(2.2, ao * (0.62 + green));
      colors[index * 3 + 2] = Math.min(2.2, ao * (0.62 + blue));
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  }

  // Merge static meshes by material to keep short draw lists; preserve the animated gate.
  fixed.updateMatrixWorld(true);
  const bags = new Map<Material, BufferGeometry[]>();
  fixed.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    if (Array.isArray(object.material)) {
      return;
    }
    const geometry = object.geometry.index
      ? object.geometry.toNonIndexed()
      : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    if (object.material instanceof MeshStandardMaterial) {
      bakeVertexLight(geometry);
    }
    const list = bags.get(object.material) ?? [];
    list.push(geometry);
    bags.set(object.material, list);
  });
  set.remove(fixed);
  for (const [mat, list] of bags) {
    const merged = mergeGeometries(list, false);
    if (merged) {
      const bakedMaterial = mat instanceof MeshStandardMaterial ? mat.clone() : mat;
      if (bakedMaterial instanceof MeshStandardMaterial) {
        bakedMaterial.vertexColors = true;
      }
      const mergedMesh = mesh(set, merged, bakedMaterial);
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
    }
    for (const geometry of list) {
      geometry.dispose();
    }
  }

  return {
    set,
    gate,
    shadow,
    open(t: number) {
      gate.position.y = 4.15 * MathUtils.clamp(t, 0, 1);
    },
  };
}
