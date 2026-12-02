import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
} from "three";
import type { Material, Scene } from "three";
import { box, group, material } from "../../entities/primitives";

const CHUNK = 234;

export interface NightRoad {
  advance(distance: number, z: number): void;
  setVisible(visible: boolean): void;
  /** Reset runtime state (`behindReady`, stars z, light) to constructed values; visuals unchanged. */
  reset(): void;
  /** Remove road/stars/clones/light from scene; dispose created geometries/materials/texture once. */
  dispose(): void;
}

export function nightRoad(scene: Scene): NightRoad {
  const road = group(scene);
  const ground = material("#0b1830", 0.82);
  const asphalt = material("#141e32", 0.55, 0.1);
  const metal = material("#33445d", 0.58, 0.19);
  const dark = material("#0b152a", 0.98);
  const neon = (color: string) => new MeshBasicMaterial({ color });
  const silver = neon("#63929f");
  const lane = neon("#9bbacb");
  const side = neon("#69c8ee");
  const star = neon("#a8dff7");
  const rose = neon("#d6729e");
  const startZ = -13.1;
  const mid = startZ - CHUNK / 2;

  box(road, ground, 182, 0.18, CHUNK, 0, -0.16, mid);
  box(road, asphalt, 9.6, 0.126, CHUNK, 0, -0.07, mid);
  for (const sign of [-1, 1]) {
    box(road, silver, 0.068, 0.01, CHUNK, sign * 3.73, -0.001, mid);
    box(road, metal, 0.09, 0.12, CHUNK, sign * 4.77, 0.59, mid);
  }

  function many(geometry: BufferGeometry, mat: Material, placements: number[][]): InstancedMesh {
    const batch = new InstancedMesh(geometry, mat, placements.length);
    const object = new Object3D();
    placements.forEach((value, index) => {
      object.position.set(value[0], value[1], value[2]);
      object.scale.set(value[3] ?? 1, value[4] ?? 1, value[5] ?? 1);
      object.updateMatrix();
      batch.setMatrixAt(index, object.matrix);
    });
    road.add(batch);
    return batch;
  }

  many(
    new BoxGeometry(0.105, 0.012, 1.47),
    lane,
    Array.from({ length: 65 }, (_, index) => [0, 0.002, startZ - 1.8 - index * 3.6]),
  );

  const posts: number[][] = [];
  const lamps: number[][] = [];
  const bars: number[][] = [];
  const rays: number[][] = [];
  for (const sign of [-1, 1]) {
    for (let index = 0; index < 50; index++) {
      posts.push([sign * 4.75, 0.285, startZ - (index + 0.5) * (CHUNK / 50)]);
    }
    for (let index = 0; index < 18; index++) {
      const x = sign * 5.36;
      const z = startZ - 6 - index * 13 + (sign > 0 ? -0.8 : 1.3);
      lamps.push([x, 2.62, z]);
      bars.push([sign * 4.74, 5.13, z]);
      rays.push([sign * 4.22, 5.058, z]);
    }
  }
  many(new BoxGeometry(0.07, 0.6, 0.1), metal, posts);
  many(new BoxGeometry(0.092, 5.24, 0.1), metal, lamps);
  many(new BoxGeometry(1.3, 0.085, 0.14), metal, bars);
  many(new BoxGeometry(0.38, 0.042, 0.16), star, rays);

  const gen = (index: number): number => {
    const value = Math.sin(index * 126.712 + 37.18) * 43758.5453;
    return value - Math.floor(value);
  };
  const buildings: number[][] = [];
  const windows: number[][] = [];
  const pinks: number[][] = [];
  for (let index = 0; index < 88; index++) {
    const sign = index % 2 ? 1 : -1;
    const x = sign * (10 + gen(index * 5) * 43);
    const z = -32 - gen(index * 5 + 1) * 168;
    const width = 2 + gen(index * 5 + 2) * 6;
    const height = 2 + gen(index * 5 + 3) * 14;
    const depth = 2 + gen(index * 5 + 4) * 5;
    buildings.push([x, height * 0.5 - 0.1, z, width, height, depth]);
    if (index % 2) {
      for (let k = 0; k < Math.min(6, height * 0.5); k++) {
        if (gen(index + 80 + k) > 0.39) {
          const target = gen(index + k + 300) > 0.78 ? pinks : windows;
          target.push([
            x + 0.13 * width,
            height - 0.65 - k * 0.85,
            z + depth * 0.5 + 0.012,
            0.62,
            1,
            1,
          ]);
        }
      }
    }
  }
  many(new BoxGeometry(1, 1, 1), dark, buildings);
  many(new BoxGeometry(1, 0.09, 0.034), side, windows);
  many(new BoxGeometry(1, 0.09, 0.034), rose, pinks);

  const sky: number[] = [];
  for (let index = 0; index < 120; index++) {
    sky.push(
      (gen(index * 4 + 500) - 0.5) * 180,
      5 + gen(index * 4 + 501) * 68,
      -160 - gen(index * 4 + 502) * 37,
    );
  }
  const skyGeometry = new BufferGeometry();
  skyGeometry.setAttribute("position", new Float32BufferAttribute(sky, 3));
  const stars = new Points(
    skyGeometry,
    new PointsMaterial({ color: "#86add0", size: 0.18, transparent: true, opacity: 0.75 }),
  );
  scene.add(stars);

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 64;
  const context = glowCanvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D is unavailable.");
  }
  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, "#ffffffaa");
  gradient.addColorStop(0.34, "#ffffff44");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(glowCanvas);
  const glowMaterial = new MeshBasicMaterial({
    map: texture,
    color: "#368af4",
    transparent: true,
    opacity: 0.33,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const plane = new PlaneGeometry(4.2, 7.7);
  plane.rotateX(-Math.PI / 2);
  many(
    plane,
    glowMaterial,
    rays.map((value) => [value[0], 0.008, value[2]]),
  );

  const ahead = road.clone();
  const behind = road.clone();
  ahead.position.z = -CHUNK;
  behind.position.z = CHUNK;
  behind.visible = false;
  scene.add(ahead, behind);

  const light = new PointLight("#41a8ff", 34, 11, 2);
  scene.add(light);

  let visible = true;
  let behindReady = false;

  function applyVisibility(): void {
    road.visible = visible;
    stars.visible = visible;
    ahead.visible = visible;
    behind.visible = visible && behindReady;
    light.visible = visible;
  }

  return {
    advance(distance, z) {
      behindReady = distance >= CHUNK;
      behind.visible = visible && behindReady;
      stars.position.z = z;
      light.position.set(-4.2, 4.5, z - 3);
      light.intensity = distance < 10 ? 0 : 34 + 20 * Math.cos((distance * 2 * Math.PI) / 13);
    },
    setVisible(next: boolean) {
      visible = next;
      applyVisibility();
    },
    reset() {
      behindReady = false;
      stars.position.z = 0;
      light.position.set(0, 0, 0);
      light.intensity = 34;
      applyVisibility();
    },
    dispose() {
      scene.remove(road, ahead, behind, stars, light);
      // Clones (`ahead`/`behind`) share geometry/materials with `road`; dispose once on originals.
      const geometries = new Set<BufferGeometry>();
      const materials = new Set<Material>();
      const collect = (object: Object3D): void => {
        const renderable = object as Object3D & {
          geometry?: BufferGeometry;
          material?: Material | Material[];
        };
        if (renderable.geometry) {
          geometries.add(renderable.geometry);
        }
        const material = renderable.material;
        if (Array.isArray(material)) {
          for (const entry of material) {
            materials.add(entry);
          }
        } else if (material) {
          materials.add(material);
        }
      };
      road.traverse(collect);
      stars.traverse(collect);
      for (const geometry of geometries) {
        geometry.dispose();
      }
      for (const material of materials) {
        material.dispose();
      }
      texture.dispose();
    },
  };
}
