import { MathUtils, OrthographicCamera, Scene, Vector3 } from "three";
import type { Texture, WebGLRenderer } from "three";
import { buildWasherModel } from "./build-washer-model";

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
  /** Compile the private washer scene before first use (loading screen). */
  warmup(renderer: WebGLRenderer): Promise<void>;
  dispose(): void;
}

// First-person prop. Unit length in this small scene is an authored screen unit;
// the nozzle is a real anchor on the mesh, so the projected jet stays attached.
export function createWasher(environment: Texture | null, clearcoat = true): Washer {
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 1, 0, 1, 2200);
  camera.position.z = 900;
  // Borrowed environment map: referenced, never disposed here.
  scene.environment = environment;
  scene.environmentIntensity = 0.66;

  const model = buildWasherModel(clearcoat);
  const { root, tilt, nozzle, beads } = model;
  scene.add(...model.lights);
  scene.add(root);
  for (const bead of beads) {
    scene.add(bead.o);
  }

  const point = new Vector3();
  let width = 0;
  let height = 0;
  let nextDrip = 0;
  let slot = 0;
  let drops = 0;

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

  let disposed = false;
  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    scene.remove(...model.lights);
    scene.remove(root);
    for (const bead of beads) {
      scene.remove(bead.o);
    }
    model.dispose();
  }

  return {
    place,
    hide,
    render,
    drip,
    state: () => ({ drops, nozzleZ: point.z }),
    warmup: async (renderer) => {
      await renderer.compileAsync(scene, camera);
    },
    dispose,
  };
}
