import {
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from "three";
import type { Camera, Scene } from "three";

const clamp = (value: number) => MathUtils.clamp(value, 0, 1);
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** Smoke sprite canvas size (square). */
const TEXTURE_SIZE = 128;
/** Number of radial blobs composited into the sprite. */
const BLOBS = 12;
/** Pooled puff capacity. */
const COUNT = 92;
/** Emission window: `time > 0.96 && time < 2.67`. */
const EMIT_START = 0.96;
const EMIT_END = 2.67;
/** Seconds between emissions; two puffs (one per side) per emission. */
const EMIT_INTERVAL = 0.022;
/** Fade-in/out tail on puff life. */
const FADE_LIFE = 0.28;

interface Puff {
  p: Vector3;
  v: Vector3;
  life: number;
  max: number;
  scale: number;
  rot: number;
}

export interface FinaleSmoke {
  /** Accumulate emission; window `0.96 < time < 2.67`, interval `0.022`, exact puff params. */
  emit(time: number, dt: number, z: number): void;
  /** Integrate + billboard; `rotateZ(rot + age * 0.63)`; compaction; `count` update. */
  update(dt: number, camera: Camera): void;
  /** Clear pool; `count = 0`. */
  reset(): void;
  /** Remove from scene + dispose geometry/material/texture. */
  dispose(): void;
  /** Live rendered puff count. */
  readonly count: number;
}

/** 128x128 canvas texture: 12 radial blobs, exact stops/angles. */
function makeSmokeTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D is unavailable.");
  }
  const half = TEXTURE_SIZE / 2;
  for (let index = 0; index < BLOBS; index++) {
    const angle = index * 3.883;
    const radius = index ? 15 + (index % 3) * 5 : 0;
    const size = 22 + (index % 5) * 4;
    const x = half + Math.cos(angle) * radius;
    const y = half + Math.sin(angle) * radius;
    const gradient = context.createRadialGradient(x, y, 1, x, y, size);
    gradient.addColorStop(0, "#ffffff60");
    gradient.addColorStop(0.55, "#ffffff34");
    gradient.addColorStop(1, "#ffffff00");
    context.fillStyle = gradient;
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  }
  return new CanvasTexture(canvas);
}

/** Finale tire-smoke `InstancedMesh` (`PlaneGeometry(1,1)` x92, `#b9dcf8`, opacity `0.34`). */
export function createFinaleSmoke(scene: Scene): FinaleSmoke {
  const smokeTexture = makeSmokeTexture();
  const geometry = new PlaneGeometry(1, 1);
  const material = new MeshBasicMaterial({
    color: "#b9dcf8",
    map: smokeTexture,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: DoubleSide,
  });
  const smoke = new InstancedMesh(geometry, material, COUNT);
  smoke.instanceMatrix.setUsage(DynamicDrawUsage);
  smoke.frustumCulled = false;
  smoke.count = 0;
  smoke.renderOrder = 6;
  scene.add(smoke);

  const puffs: Puff[] = Array.from({ length: COUNT }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    life: 0,
    max: 0,
    scale: 1,
    rot: 0,
  }));
  let cursor = 0;
  let emission = 0;
  const temp = new Object3D();

  function emit(time: number, dt: number, z: number): void {
    if (time > EMIT_START && time < EMIT_END) {
      emission += dt;
      while (emission > EMIT_INTERVAL) {
        emission -= EMIT_INTERVAL;
        for (const side of [-1, 1]) {
          const puff = puffs[cursor++ % COUNT];
          puff.max = puff.life = 0.72 + Math.random() * 0.54;
          puff.p.set(
            side * (0.93 + Math.random() * 0.13),
            0.19 + Math.random() * 0.16,
            z + 1.25 + Math.random() * 0.26,
          );
          puff.v.set(
            side * (0.3 + Math.random() * 1.2),
            0.38 + Math.random() * 0.78,
            1.1 + Math.random() * 1.4,
          );
          puff.scale = 0.58 + Math.random() * 0.37;
          puff.rot = Math.random() * 6.28;
        }
      }
    }
  }

  function update(dt: number, camera: Camera): void {
    let rendered = 0;
    for (const puff of puffs) {
      if (puff.life <= 0) {
        continue;
      }
      puff.life -= dt;
      if (puff.life <= 0) {
        continue;
      }
      puff.p.addScaledVector(puff.v, dt);
      const age = 1 - puff.life / puff.max;
      const size = puff.scale * (0.75 + age * 1.9) * smooth(puff.life / FADE_LIFE);
      temp.position.copy(puff.p);
      temp.quaternion.copy(camera.quaternion);
      temp.rotateZ(puff.rot + age * 0.63);
      temp.scale.set(size, size, 1);
      temp.updateMatrix();
      smoke.setMatrixAt(rendered++, temp.matrix);
    }
    smoke.count = rendered;
    if (rendered) {
      smoke.instanceMatrix.needsUpdate = true;
    }
  }

  function reset(): void {
    cursor = 0;
    emission = 0;
    for (const puff of puffs) {
      puff.p.set(0, 0, 0);
      puff.v.set(0, 0, 0);
      puff.life = 0;
      puff.max = 0;
      puff.scale = 1;
      puff.rot = 0;
    }
    smoke.count = 0;
    smoke.instanceMatrix.needsUpdate = true;
  }

  function dispose(): void {
    scene.remove(smoke);
    geometry.dispose();
    material.dispose();
    smokeTexture.dispose();
  }

  return {
    emit,
    update,
    reset,
    dispose,
    get count() {
      return smoke.count;
    },
  };
}
