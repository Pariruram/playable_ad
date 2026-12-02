import { Vector3 } from "three";
import type { Camera, Scene, WebGLRenderer } from "three";
import { createWasher } from "./washer-view";
import type { WasherState } from "./washer-view";
import { createWashOverlayView } from "./wash-overlay-view";
import type { WashFxElements } from "./wash-overlay-view";
import { createWashParticles, projectToCss } from "./wash-particles";
import { createWashJet } from "./wash-jet";
import type { JetFrame } from "./wash-jet";

export type { WashFxElements } from "./wash-overlay-view";

export interface WashFxState extends WasherState {
  visible: boolean;
}

export interface WashFx {
  frame(
    now: number,
    canWash: boolean,
    impact: Vector3 | null,
    active: boolean,
    screen: [number, number] | null,
    idle?: boolean,
  ): void;
  celebration(): void;
  render(renderer: WebGLRenderer): void;
  /** Compile the washer scene so the first spray does not compile shaders. */
  warmup(renderer: WebGLRenderer): Promise<void>;
  state(): WashFxState;
  dispose(): void;
}

/** Eight world-space win glints (projected with the live camera). */
const GLINT_PLACES: ReadonlyArray<readonly [number, number, number]> = [
  [-0.8, 1.24, 1.57],
  [0.62, 1.35, 1.74],
  [-0.48, 1.89, 0.13],
  [-1.12, 0.87, 0.53],
  [0.56, 1.81, 0.5],
  [-0.76, 1.11, -1.37],
  [0.36, 1.09, 1.96],
  [-0.68, 1.75, 0.62],
];

/**
 * Wash FX composition: washer orchestration + SVG overlay + 3D spray particles.
 * Public `WashFx` surface consumed by `WashStage` is unchanged.
 */
export function createWashFx(
  scene: Scene,
  camera: Camera,
  elements: WashFxElements,
  clearcoat = true,
): WashFx {
  const washer = createWasher(scene.environment, clearcoat);
  const overlay = createWashOverlayView(elements);
  const particles = createWashParticles(scene);
  const jet = createWashJet();
  let jetFrame: JetFrame | null = null;

  const projection = new Vector3();
  const glintPoint = new Vector3();
  const toward = new Vector3();
  const idleAim = new Vector3(0, 1.05, 0);
  let last = 0;
  let emit = 0;
  let visible = false;
  let shown = 0;
  let handleX = 0;
  let handleY = 0;
  let angle = 0;
  let pitch = 0.46;
  let disposed = false;

  const project = (position: Vector3, width: number, height: number): [number, number] =>
    projectToCss(camera, position, width, height, projection);

  function frame(
    now: number,
    canWash: boolean,
    impact: Vector3 | null,
    active: boolean,
    screen: [number, number] | null,
    idle = false,
  ): void {
    if (disposed) {
      return;
    }
    const width = innerWidth;
    const height = innerHeight;
    const dt = Math.min(0.045, Math.max(0, (now - (last || now)) / 1000));
    last = now;

    if (canWash) {
      const nozzleWidth = Math.min(126, Math.max(72, width * 0.2), height * 0.242);
      const scale = (2 * nozzleWidth) / 112;
      const aim = impact
        ? project(impact, width, height)
        : active && screen
          ? screen
          : project(idleAim, width, height);
      const [targetX, targetY] = aim;
      const sway = idle ? Math.sin(now * 0.0024) : 0;
      const bob = idle ? Math.cos(now * 0.0038) : 0;
      const baseX = active
        ? width * (0.824 + (targetX / width - 0.5) * 0.21)
        : width * (0.85 + 0.024 * sway);
      const baseY = height * (active ? 0.929 : 0.944 + 0.009 * bob);
      const targetAngle = Math.atan2(targetX - baseX, baseY - targetY);
      if (!visible) {
        handleX = baseX;
        handleY = baseY;
        angle = targetAngle;
        pitch = 0.5;
      }
      const k = 1 - Math.exp(-26 * Math.max(dt, 0.011));
      handleX += (baseX - handleX) * k;
      handleY += (baseY - handleY) * k;
      angle += (targetAngle - angle) * k;
      const maxBarrel = (Math.hypot(targetX - handleX, targetY - handleY) - 28) / (152 * scale);
      const wantPitch = Math.acos(
        Math.min(1, Math.max(0.27, Math.min(idle ? 0.77 : 0.87, maxBarrel))),
      );
      // Foreshorten when aiming low so the larger foreground prop cannot pass the target.
      pitch += (wantPitch - pitch) * k;
      const [tipX, tipY] = washer.place(width, height, handleX, handleY, angle, scale, pitch);
      visible = true;
      washer.drip(now, idle);

      if (active) {
        jetFrame = { width, height, tipX, tipY, x: aim[0], y: aim[1], now };
      } else {
        jetFrame = null;
      }

      if (impact && active) {
        emit += dt;
        if (emit > 0.022 || !shown) {
          emit = 0;
          const direction = toward.copy(camera.position).sub(impact).normalize();
          particles.burst(impact, direction, 5);
        }
        shown = 1;
      } else {
        shown = 0;
      }
    } else {
      washer.hide();
      jetFrame = null;
      visible = false;
      shown = 0;
    }

    particles.update(dt);
  }

  function celebration(): void {
    if (disposed) {
      return;
    }
    const width = innerWidth;
    const height = innerHeight;
    const projected = GLINT_PLACES.map(([x, y, z]) =>
      project(glintPoint.set(x, y, z), width, height),
    );
    overlay.celebrate(projected);
  }

  return {
    frame,
    celebration,
    render: (renderer) => {
      washer.render(renderer);
      jet.draw(renderer, jetFrame);
    },
    warmup: (renderer) => washer.warmup(renderer),
    state: () => ({ ...washer.state(), visible }),
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      particles.dispose();
      overlay.dispose();
      jet.dispose();
      washer.dispose();
    },
  };
}
