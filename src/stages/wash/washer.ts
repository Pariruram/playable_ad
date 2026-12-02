import {
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  OrthographicCamera,
  Scene,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { BufferGeometry, Material, Texture } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { WebGLRenderer } from "three";

interface Bead {
  o: Mesh;
  born: number;
  x: number;
  y: number;
  z: number;
  size: number;
}

export interface WasherState {
  drops: number;
  nozzleZ: number;
}

export interface Washer {
  place(
    w: number,
    h: number,
    x: number,
    y: number,
    angle: number,
    scale: number,
    pitch: number,
  ): [number, number];
  hide(): void;
  render(renderer: WebGLRenderer): void;
  drip(now: number, on: boolean): void;
  state(): WasherState;
}

// First-person prop. Unit length in this small scene is an authored screen unit;
// the nozzle is a real anchor on the mesh, so the projected jet stays attached.
export function createWasher(environment: Texture | null): Washer {
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 1, 0, 1, 2200);
  camera.position.z = 900;
  scene.environment = environment;
  scene.environmentIntensity = 0.66;

  const hemi = new HemisphereLight("#f5faff", "#4a546e", 1.7);
  const white = new DirectionalLight("#fff1d2", 3.15);
  const blue = new DirectionalLight("#78dcff", 2.15);
  white.position.set(-110, 180, 150);
  blue.position.set(120, 70, -100);
  scene.add(hemi, white, blue);

  const root = new Group();
  const tilt = new Group();
  const gun = new Group();
  scene.add(root);
  root.add(tilt);
  tilt.add(gun);
  gun.rotation.y = -0.53;

  const mat = (color: string, roughness: number, metalness = 0) =>
    new MeshPhysicalMaterial({
      color,
      roughness,
      metalness,
      clearcoat: 0.23,
      clearcoatRoughness: 0.35,
    });
  const plastic = mat("#142136", 0.45);
  const edge = mat("#40566c", 0.34, 0.16);
  const black = mat("#080e19", 0.72);
  const yellow = mat("#ffa90f", 0.31);
  const gold = mat("#ffc53a", 0.31);
  const steel = mat("#b7d2de", 0.24, 0.52);
  const rubber = mat("#24354a", 0.62);
  const fabric = mat("#344d72", 0.72);
  const finger = mat("#4d6689", 0.68);
  const pad = mat("#607d9f", 0.65);

  function mesh(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
    const object = new Mesh(geometry, material);
    object.position.set(x, y, z);
    gun.add(object);
    return object;
  }
  function round(
    material: Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    radius: number,
  ): Mesh {
    return mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material, x, y, z);
  }
  function cyl(
    material: Material,
    r1: number,
    r2: number,
    h: number,
    x: number,
    y: number,
    z: number,
  ): Mesh {
    return mesh(new CylinderGeometry(r1, r2, h, 18, 1), material, x, y, z);
  }
  function shape(
    points: number[][],
    material: Material,
    depth: number,
    z: number,
    bevel = 2,
  ): Mesh {
    const outline = new Shape();
    outline.moveTo(...(points[0] as [number, number]));
    for (const point of points.slice(1)) {
      outline.lineTo(...(point as [number, number]));
    }
    outline.closePath();
    const geometry = new ExtrudeGeometry(outline, {
      depth,
      steps: 1,
      curveSegments: 8,
      bevelEnabled: bevel > 0,
      bevelSegments: 3,
      bevelThickness: bevel,
      bevelSize: bevel,
    });
    return mesh(geometry, material, 0, 0, z - depth / 2);
  }

  // Steel lance, ribbed coupling, fan tip.
  cyl(steel, 3.55, 4.15, 87, 0, 91, 0);
  cyl(edge, 6, 6.65, 14, 0, 46, 0);
  cyl(plastic, 6.65, 8.8, 14, 0, 37, 0);
  for (let index = 0; index < 3; index++) {
    cyl(rubber, 7.15, 7.15, 1.9, 0, 43 + index * 3, 0);
  }
  cyl(black, 5.15, 6.55, 9, 0, 137.5, 0);
  round(plastic, 12.4, 13, 9.8, 0, 144, 0, 2.1);
  round(edge, 11, 2.5, 8.6, 0, 149.5, 0, 1);
  round(black, 5.4, 1.6, 3.7, 0, 151.1, 0, 0.55);
  const nozzle = new Group();
  nozzle.position.y = 152;
  gun.add(nozzle);

  // Moulded housing, side panels, rubber grip and hollow trigger guard.
  shape(
    [
      [-20, 17],
      [-15, 30],
      [4, 35],
      [14, 31],
      [19, 19],
      [19, 10],
      [10, 5],
      [-19, 7],
    ],
    plastic,
    17,
    0,
    2.1,
  );
  shape(
    [
      [-15, 18],
      [-11, 28],
      [4, 33],
      [11, 28],
      [15, 19],
      [16, 12],
      [6, 10],
      [-13, 11],
    ],
    yellow,
    18.8,
    0,
    1.9,
  );
  for (const sign of [-1, 1]) {
    round(gold, 17, 4.7, 1.2, -0.5, 23, sign * 11, 0.55).rotation.z = 0.2;
    for (let index = 0; index < 3; index++) {
      round(plastic, 1.8, 6, 1.55, -9 + index * 3.5, 15, sign * 11.6, 0.65).rotation.z = -0.25;
    }
  }
  shape(
    [
      [3, 11],
      [17, 10],
      [20, 4],
      [14, -27],
      [9, -32],
      [-3, -28],
      [-2, -13],
    ],
    plastic,
    11,
    0,
    2,
  );
  for (let index = 0; index < 4; index++) {
    round(rubber, 10, 1.6, 12.2, 8 - index * 0.2, -9 - index * 4, 0, 0.7).rotation.z = -0.16;
  }

  function tube(points: number[][], radius: number, material: Material): void {
    const path = new CatmullRomCurve3(
      points.map((point) => new Vector3(...(point as [number, number, number]))),
    );
    mesh(new TubeGeometry(path, 14, radius, 7, false), material);
  }
  tube(
    [
      [-14, 10, 0],
      [-19, 2, 0],
      [-17, -9, 0],
      [-10, -16, 0],
      [-3, -17, 0],
      [4, -16, 0],
    ],
    2.2,
    plastic,
  );
  tube(
    [
      [-6, 9, 0],
      [-8, 3, 0],
      [-5, -1, 0],
    ],
    2.4,
    gold,
  );
  cyl(black, 4.5, 4.3, 8, 10, -31, 0).rotation.z = 0.27;
  tube(
    [
      [9, -33, 0],
      [7, -44, 1],
      [12, -56, 1],
      [20, -68, -1],
    ],
    2.5,
    black,
  );

  // Gloved palm, individually rounded fingers and cuff wrapped around the grip.
  const palm = round(fabric, 17, 25, 15, 16, -16, 3, 6.4);
  palm.rotation.z = 0.36;
  const wrist = round(rubber, 19, 19, 18, 24, -34, 3, 6);
  wrist.rotation.z = 0.48;
  const cuff = round(fabric, 21, 15, 19, 28, -43, 3, 5.3);
  cuff.rotation.z = 0.48;
  round(pad, 21.5, 2.7, 20, 27, -40, 3, 1.2).rotation.z = 0.48;
  for (let index = 0; index < 4; index++) {
    const joint = round(
      finger,
      12 - index * 0.65,
      5.4,
      7.2,
      6 + index * 0.62,
      -6 - index * 5.5,
      7.1,
      2.55,
    );
    joint.rotation.z = 0.39;
    round(pad, 4.6, 1.25, 1, 5 + index * 0.7, -5.4 - index * 5.5, 10.55, 0.48).rotation.z = 0.39;
  }
  const thumb = round(finger, 13, 6.2, 6.9, 14, -4, 8.9, 3);
  thumb.rotation.z = 0.67;

  const beadGeometry = new SphereGeometry(1, 12, 8);
  const beadMaterial = new MeshPhysicalMaterial({
    color: "#81e0ff",
    roughness: 0.18,
    metalness: 0.2,
    clearcoat: 1,
    transparent: true,
    opacity: 0.88,
  });
  const beads: Bead[] = Array.from({ length: 5 }, () => {
    const object = new Mesh(beadGeometry, beadMaterial);
    scene.add(object);
    object.visible = false;
    return { o: object, born: -Infinity, x: 0, y: 0, z: 0, size: 0 };
  });

  // T4.8: merge static pieces inside `gun` by material + attribute signature to shorten the draw list.
  // `root`, `tilt`, `gun`, `nozzle` and the animated `beads` (scene children) are untouched; materials stay shared.
  mergeStaticGunMeshes();

  const point = new Vector3();
  let width = 0;
  let height = 0;
  let nextDrip = 0;
  let slot = 0;
  let drops = 0;

  function mergeStaticGunMeshes(): void {
    const staticMeshes = gun.children.filter((child): child is Mesh => child instanceof Mesh);
    const bags = new Map<string, { material: Material; list: BufferGeometry[] }>();
    for (const object of staticMeshes) {
      const { material } = object;
      if (Array.isArray(material)) {
        continue; // never merge multi-material pieces; leave them untouched
      }
      // Bake each piece's local transform into a copy; children are direct children of `gun`.
      object.updateMatrix();
      const geometry = object.geometry.index
        ? object.geometry.toNonIndexed()
        : object.geometry.clone();
      geometry.applyMatrix4(object.matrix);
      const key = `${material.uuid}|${attributeSignature(geometry)}`;
      const bag = bags.get(key);
      if (bag) {
        bag.list.push(geometry);
      } else {
        bags.set(key, { material, list: [geometry] });
      }
    }
    // Merge everything first; only mutate the scene if every bag merges cleanly.
    const merged: Array<{ mesh: Mesh; sources: BufferGeometry[] }> = [];
    for (const { material, list } of bags.values()) {
      const geometry = mergeGeometries(list, false);
      if (!geometry) {
        for (const source of list) {
          source.dispose();
        }
        for (const entry of merged) {
          entry.mesh.geometry.dispose();
          for (const source of entry.sources) {
            source.dispose();
          }
        }
        throw new Error(
          "washer: mergeGeometries failed (mismatched attributes); refusing to drop pieces",
        );
      }
      merged.push({ mesh: new Mesh(geometry, material), sources: list });
    }
    for (const object of staticMeshes) {
      if (Array.isArray(object.material)) {
        continue;
      }
      gun.remove(object);
      object.geometry.dispose(); // dispose original geometries after merge
    }
    for (const { mesh, sources } of merged) {
      gun.add(mesh);
      for (const source of sources) {
        source.dispose(); // dispose per-piece copies
      }
    }
  }

  function attributeSignature(geometry: BufferGeometry): string {
    return Object.keys(geometry.attributes)
      .sort()
      .map((name) => {
        const attribute = geometry.attributes[name];
        return `${name}:${attribute ? attribute.itemSize : 0}:${attribute?.normalized ? 1 : 0}`;
      })
      .join(",");
  }

  function place(
    w: number,
    h: number,
    x: number,
    y: number,
    angle: number,
    scale: number,
    pitch: number,
  ): [number, number] {
    if (w !== width || h !== height) {
      width = w;
      height = h;
      camera.right = w;
      camera.top = h;
      camera.updateProjectionMatrix();
    }
    root.visible = true;
    root.position.set(x, h - y, 0);
    root.rotation.z = -angle;
    root.scale.setScalar(scale);
    // Orthographic viewmodel camera is on +Z: the barrel runs away from it, into the car.
    tilt.rotation.x = -pitch;
    nozzle.getWorldPosition(point);
    return [point.x, h - point.y];
  }

  function drip(now: number, on: boolean): void {
    if (on && (!nextDrip || now >= nextDrip)) {
      const drop = beads[slot++ % beads.length];
      drop.born = now;
      drop.x = point.x;
      drop.y = point.y - 2;
      drop.z = point.z;
      drop.size = MathUtils.clamp(width * 0.005, 2.5, 4.5);
      nextDrip = now + 470 + Math.random() * 420;
    }
    if (!on) {
      nextDrip = 0;
    }
    drops = 0;
    for (const drop of beads) {
      const age = (now - drop.born) / 1000;
      drop.o.visible = age < 0.58;
      if (!drop.o.visible) {
        continue;
      }
      drops++;
      const grow = Math.min(1, 0.16 + age * 9);
      const radius = drop.size * grow * Math.min(1, (0.58 - age) * 11);
      drop.o.position.set(drop.x - 13 * age, drop.y - 32 * age - 425 * age * age, drop.z + 4);
      drop.o.scale.set(radius, radius * (1.12 + 2.1 * age), radius);
    }
  }

  function hide(): void {
    root.visible = false;
    nextDrip = 0;
    drops = 0;
    for (const drop of beads) {
      drop.born = -Infinity;
      drop.o.visible = false;
    }
  }

  function render(renderer: WebGLRenderer): void {
    if (!root.visible) {
      return;
    }
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.clearDepth();
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  return {
    place,
    hide,
    render,
    drip,
    state: () => ({ drops, nozzleZ: point.z }),
  };
}
