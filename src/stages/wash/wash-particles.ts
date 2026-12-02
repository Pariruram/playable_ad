import {
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import type { Camera, Scene } from "three";

interface Drop {
  p: Vector3;
  v: Vector3;
  life: number;
  max: number;
  scale: number;
}

/** Pooled spray particles. `renderOrder = 4`, rendered in the main scene pass. */
const COUNT = 48;

export interface WashParticles {
  /** Spawn `density` drops at `at`, pushed toward `toward` (exact RNG order). */
  burst(at: Vector3, toward: Vector3, density: number): void;
  /** Integrate + rewrite `instanceMatrix`; runs every frame, even when not washing. */
  update(dt: number): void;
  dispose(): void;
}

/** NDC -> CSS pixels (origin top-left), using logical viewport size, not DPR. */
export function projectToCss(
  camera: Camera,
  position: Vector3,
  width: number,
  height: number,
  target = new Vector3(),
): [number, number] {
  target.copy(position).project(camera);
  return [(target.x * 0.5 + 0.5) * width, (0.5 - target.y * 0.5) * height];
}

/** Instanced spray pool: 84 drops, `#a6efff`, gravity, billboarded along velocity. */
export function createWashParticles(scene: Scene): WashParticles {
  const drops: Drop[] = Array.from({ length: COUNT }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    life: 0,
    max: 0,
    scale: 0,
  }));
  const temp = new Object3D();
  const up = new Vector3(0, 1, 0);
  const fly = new Vector3();
  const poolMaterial = new MeshBasicMaterial({
    color: "#a6efff",
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
  });
  const pool = new InstancedMesh(new SphereGeometry(1, 7, 5), poolMaterial, COUNT);
  pool.instanceMatrix.setUsage(DynamicDrawUsage);
  pool.count = 0;
  pool.renderOrder = 4;
  pool.frustumCulled = false;
  scene.add(pool);

  let dropIndex = 0;
  let disposed = false;

  function burst(at: Vector3, toward: Vector3, density: number): void {
    if (disposed) {
      return;
    }
    for (let index = 0; index < density; index++) {
      const drop = drops[dropIndex++ % COUNT];
      drop.max = drop.life = 0.2 + Math.random() * 0.33;
      drop.scale = 0.013 + Math.random() * 0.026;
      drop.p.copy(at).addScaledVector(toward, 0.045);
      drop.v
        .copy(toward)
        .multiplyScalar(0.38 + Math.random() * 1.25)
        .add(
          fly.set(
            (Math.random() - 0.5) * 2.7,
            0.48 + Math.random() * 1.93,
            (Math.random() - 0.5) * 2.5,
          ),
        );
    }
  }

  function update(dt: number): void {
    if (disposed) {
      return;
    }
    let rendered = 0;
    for (const drop of drops) {
      if (drop.life <= 0) {
        continue;
      }
      drop.life -= dt;
      if (drop.life <= 0) {
        continue;
      }
      drop.p.addScaledVector(drop.v, dt);
      drop.v.y -= dt * 6;
      const size = drop.scale * Math.min(1, (drop.life / drop.max) * 2.7);
      temp.position.copy(drop.p);
      temp.scale.set(size, size * 1.48, size);
      temp.quaternion.setFromUnitVectors(up, fly.copy(drop.v).normalize());
      temp.updateMatrix();
      pool.setMatrixAt(rendered++, temp.matrix);
    }
    pool.count = rendered;
    if (rendered) {
      pool.instanceMatrix.needsUpdate = true;
    }
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    scene.remove(pool);
    pool.geometry.dispose();
    poolMaterial.dispose();
    pool.dispose();
  }

  return { burst, update, dispose };
}
