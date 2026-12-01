import { MathUtils, Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import { CAMERA } from "../config";

export interface ViewState {
  angle: number;
  zoom: number;
  look: Vector3;
}

interface Tween {
  elapsed: number;
  duration: number;
  from: ViewState;
  to: ViewState;
}

export interface CameraRig {
  readonly camera: PerspectiveCamera;
  readonly state: ViewState;
  setViewport(width: number, height: number): void;
  view(next: Partial<ViewState>): void;
  tweenTo(next: Partial<ViewState>, duration: number, reducedMotion?: boolean): void;
  update(dt: number): void;
}

const UP = new Vector3(0, 1, 0);
const START_ARM = new Vector3(...CAMERA.startArm).normalize();
const TARGET = new Vector3(...CAMERA.target);
const smooth = (x: number) => x * x * (3 - 2 * x);

export function createCameraRig(camera: PerspectiveCamera): CameraRig {
  const state: ViewState = { angle: 0, zoom: 1, look: TARGET.clone() };
  let tween: Tween | null = null;

  function apply(): void {
    const distance =
      Math.max(CAMERA.minDistance, CAMERA.fitDistance / Math.min(camera.aspect, 1)) * state.zoom;
    camera.position.copy(START_ARM).applyAxisAngle(UP, state.angle).multiplyScalar(distance).add(state.look);
    camera.lookAt(state.look);
    camera.updateMatrixWorld();
  }

  apply();

  return {
    camera,
    get state() {
      return state;
    },
    setViewport(width, height) {
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      apply();
    },
    view(next) {
      if (next.angle !== undefined) {
        state.angle = next.angle;
      }
      if (next.zoom !== undefined) {
        state.zoom = next.zoom;
      }
      if (next.look) {
        state.look.copy(next.look);
      }
      tween = null;
      apply();
    },
    tweenTo(next, duration, reducedMotion = false) {
      const target: ViewState = {
        angle: next.angle ?? state.angle,
        zoom: next.zoom ?? state.zoom,
        look: next.look?.clone() ?? state.look.clone(),
      };
      if (reducedMotion || duration <= 0) {
        state.angle = target.angle;
        state.zoom = target.zoom;
        state.look.copy(target.look);
        tween = null;
        apply();
        return;
      }
      tween = {
        elapsed: 0,
        duration,
        from: { angle: state.angle, zoom: state.zoom, look: state.look.clone() },
        to: target,
      };
    },
    update(dt) {
      if (!tween) {
        return;
      }
      tween.elapsed += dt;
      const t = MathUtils.clamp(tween.elapsed / tween.duration, 0, 1);
      const e = smooth(t);
      state.angle = MathUtils.lerp(tween.from.angle, tween.to.angle, e);
      state.zoom = MathUtils.lerp(tween.from.zoom, tween.to.zoom, e);
      state.look.lerpVectors(tween.from.look, tween.to.look, e);
      apply();
      if (t >= 1) {
        tween = null;
      }
    },
  };
}
