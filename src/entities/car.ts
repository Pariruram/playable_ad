import {
  CylinderGeometry,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import type { Group, Material, Scene } from "three";
import { loadCarModel } from "../core/assets";
import { box, group, material, mesh } from "./primitives";

interface WheelMeta {
  center: number[];
  radius: number;
  outerX: number;
}

export interface Wheel {
  pivot: Group;
  rim: Mesh;
  center: Vector3;
  radius: number;
  outerX: number;
}

export interface Hero {
  car: Group;
  body: Mesh;
  wheels: Wheel[];
  install(stage: number, variant: number): Group;
  onMount(stage: number): void;
  roll(distance: number): void;
  restore(t: number): void;
}

export async function createHero(scene: Scene): Promise<Hero> {
  const gltf = await loadCarModel();
  const root = gltf.scene;
  const body = root.getObjectByName("body");
  if (!(body instanceof Mesh) || !body.geometry.getAttribute("uv1")) {
    throw new Error("The coupe is missing its wash atlas.");
  }

  const car = group(scene);
  car.add(root);
  const wheels: Wheel[] = [];

  for (const key of ["front_l", "rear_l", "front_r", "rear_r"]) {
    const tire = root.getObjectByName(`tire_${key}`);
    const rim = root.getObjectByName(`rim_${key}`);
    if (!(tire instanceof Mesh) || !(rim instanceof Mesh)) {
      throw new Error(`The coupe is missing wheel ${key}.`);
    }
    const meta = tire.userData as WheelMeta;
    const center = new Vector3().fromArray(meta.center);
    const pivot = group(root, meta.center[0], meta.center[1], meta.center[2]);
    for (const object of [tire, rim]) {
      object.geometry.translate(-center.x, -center.y, -center.z);
      pivot.add(object);
    }
    wheels.push({
      pivot,
      rim,
      center,
      radius: meta.radius,
      outerX: meta.outerX,
    });
  }

  // Subtle impact damage in the dirty state, restored without changing topology or UVs.
  // Read/write through the attribute API so this works for BufferAttribute and
  // InterleavedBufferAttribute (the optimized GLB interleaves body attributes, stride 7);
  // never touch `vertices.array` directly.
  const vertices = body.geometry.attributes.position;
  const count = vertices.count;
  const clean = new Float32Array(count * 3);
  const damaged = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) {
    const at = index * 3;
    const x = vertices.getX(index);
    const y = vertices.getY(index);
    const z = vertices.getZ(index);
    clean[at] = x;
    clean[at + 1] = y;
    clean[at + 2] = z;
    const hood = Math.exp(
      -(((x - 0.43) / 0.28) ** 2 + ((y - 0.91) / 0.24) ** 2 + ((z + 1.44) / 0.37) ** 2),
    );
    const fender = Math.exp(
      -(((x - 0.95) / 0.29) ** 2 + ((y - 0.77) / 0.22) ** 2 + ((z + 1.27) / 0.29) ** 2),
    );
    damaged[at] = x - 0.168 * fender;
    damaged[at + 1] = y - 0.122 * hood + 0.021 * fender;
    damaged[at + 2] = z + 0.052 * hood;
  }

  function restore(t: number): void {
    for (let index = 0; index < count; index++) {
      const at = index * 3;
      vertices.setXYZ(
        index,
        MathUtils.lerp(damaged[at], clean[at], t),
        MathUtils.lerp(damaged[at + 1], clean[at + 1], t),
        MathUtils.lerp(damaged[at + 2], clean[at + 2], t),
      );
    }
    vertices.needsUpdate = true;
  }
  restore(0);

  const paint = new MeshPhysicalMaterial({
    color: "#ff5c1a",
    clearcoat: 0.97,
    roughness: 0.27,
    metalness: 0.15,
  });
  const night = material("#192839", 0.37, 0.54);
  const gun = material("#2d3c4e", 0.32, 0.56);
  const silver = material("#b8ddeb", 0.26, 0.7);
  const amber = material("#c38d41", 0.3, 0.68);
  const cold = material("#65bbd4", 0.27, 0.6);
  const hub = material("#101a26", 0.51, 0.41);

  let replacements: Array<{ q: Group; pivot: Group; rim: Mesh }> = [];

  function install(stage: number, variant: number): Group {
    const part = group(root);
    if (stage === 0) {
      const colors: Material[] = [paint, night, gun];
      const widths = [2.02, 2.18, 2.09];
      const depths = [0.21, 0.34, 0.28];
      const color = colors[variant];
      const width = widths[variant];
      const depth = depths[variant];
      box(part, color, width, 0.128, depth, 0, 0.143, -2.018, 0.061);
      box(part, night, width + 0.043, 0.053, depth + 0.075, 0, 0.082, -2.074, 0.025);
      for (const side of [-1, 1]) {
        box(part, night, 0.13, 0.102, 0.31, side * 0.58, 0.156, -1.98, 0.028);
      }
      for (const side of [-1, 1]) {
        box(part, color, 0.145, 0.115, 1.33, side * 0.968, 0.156, 0, 0.044);
        box(part, variant === 2 ? cold : night, 0.16, 0.066, 1.43, side * 0.992, 0.096, 0, 0.031);
        if (variant > 0) {
          const winglet = box(
            part,
            variant === 2 ? silver : gun,
            0.36,
            0.105,
            0.21,
            side * 0.7,
            0.205,
            -2.106,
            0.04,
          );
          winglet.rotation.z = side * 0.16;
        }
        if (variant === 2) {
          box(part, paint, 0.1, 0.15, 0.12, side * 0.93, 0.195, -1.98, 0.03);
        }
      }
    }
    if (stage === 1) {
      replacements = wheels.map(({ center, radius, outerX, pivot, rim }) => {
        const q = group(part, outerX, center.y, center.z);
        const side = Math.sign(outerX);
        const rimRadius = radius * 0.705;
        const colors: Material[] = [cold, amber, silver];
        const color = colors[variant];
        const spokes = [9, 5, 7][variant];
        const cylinder = (mat: Material, r0: number, r1: number, depth: number, x: number) => {
          const object = mesh(q, new CylinderGeometry(r0, r1, depth, 24), mat, side * x, 0, 0);
          object.rotation.z = Math.PI / 2;
          return object;
        };
        cylinder(hub, rimRadius, rimRadius, 0.042, -0.009);
        const ring = mesh(
          q,
          new TorusGeometry(rimRadius - 0.013, 0.021, 8, 36),
          color,
          side * 0.023,
        );
        ring.rotation.y = Math.PI / 2;
        for (let index = 0; index < spokes; index++) {
          const angle = ((index + 0.24) * Math.PI * 2) / spokes;
          const depth = variant === 0 ? 0.037 : variant === 1 ? 0.066 : 0.057;
          const spoke = box(
            q,
            color,
            0.043,
            rimRadius * 0.71,
            depth,
            side * 0.031,
            Math.cos(angle) * rimRadius * 0.53,
            Math.sin(angle) * rimRadius * 0.53,
            0.013,
          );
          spoke.rotation.x = angle + (variant === 0 ? 0.28 : 0);
        }
        cylinder(color, rimRadius * 0.244, rimRadius * 0.23, 0.05, 0.051);
        cylinder(night, rimRadius * 0.12, rimRadius * 0.12, 0.017, 0.081);
        return { q, pivot, rim };
      });
    }
    if (stage === 2) {
      const height = [1.12, 1.52, 1.65][variant];
      const z = 1.84;
      const width = [1.62, 1.93, 2.0][variant];
      for (const side of [-1, 1]) {
        if (variant > 0) {
          const arm = box(
            part,
            night,
            0.105,
            height - 0.96,
            0.18,
            side * 0.53,
            (height + 0.94) / 2,
            z,
            0.034,
          );
          arm.rotation.x = -0.17;
        }
        const end = box(
          part,
          paint,
          0.106,
          variant === 0 ? 0.121 : 0.19,
          0.31,
          side * (width * 0.5 - 0.031),
          height + 0.011,
          z,
          0.034,
        );
        end.rotation.x = -0.16;
      }
      const top = box(
        part,
        variant === 1 ? gun : paint,
        width,
        0.091,
        variant === 0 ? 0.18 : 0.36,
        0,
        height,
        z,
        0.036,
      );
      top.rotation.x = -0.145;
      if (variant === 2) {
        const lower = box(
          part,
          night,
          width * 0.93,
          0.067,
          0.25,
          0,
          height - 0.22,
          z + 0.038,
          0.028,
        );
        lower.rotation.x = -0.07;
      }
    }
    return part;
  }

  function onMount(stage: number): void {
    if (stage !== 1) {
      return;
    }
    root.updateMatrixWorld(true);
    for (const { q, pivot, rim } of replacements) {
      rim.visible = false;
      pivot.attach(q);
    }
  }

  function roll(distance: number): void {
    for (const wheel of wheels) {
      wheel.pivot.rotation.x = -distance / wheel.radius;
    }
  }

  return { car, body, wheels, install, onMount, roll, restore };
}
