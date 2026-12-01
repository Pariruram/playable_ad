import {
  AnimationClip,
  AnimationMixer,
  CatmullRomCurve3,
  LoopOnce,
  MathUtils,
  Matrix4,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import type { AnimationAction, PerspectiveCamera } from "three";
import { CAMERA } from "../config";

export interface ViewState {
  angle: number;
  zoom: number;
  look: Vector3;
}

/** Authored pose samples are expressed in the same angle/zoom/look space as before. */
export type PoseSampler = (progress: number) => Partial<ViewState>;

export interface AnimateOptions {
  reducedMotion?: boolean;
}

export interface CameraRig {
  readonly camera: PerspectiveCamera;
  readonly state: ViewState;
  setViewport(width: number, height: number): void;
  applyView(next: Partial<ViewState>): void;
  animate(durationMs: number, sampler: PoseSampler, options?: AnimateOptions): void;
  startIdle(now?: number): void;
  stop(): void;
  update(dt: number, now: number): void;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);
const START_ARM = new Vector3(...CAMERA.startArm).normalize();
const TARGET = new Vector3(...CAMERA.target);
const IDLE_AMPLITUDE = 0.51;
const IDLE_SPEED = 0.67;
const IDLE_ZOOM = 0.071;
const IDLE_SEGMENTS = 32;
const IDLE_ARC_DIVISIONS = 256;
const SAMPLE_RATE = 60;
const CROSS_FADE = 0.12;

interface ActivePose {
  durationMs: number;
  sampler: PoseSampler;
  start: ViewState;
}

function merge(base: ViewState, patch: Partial<ViewState>): ViewState {
  return {
    angle: patch.angle ?? base.angle,
    zoom: patch.zoom ?? base.zoom,
    look: patch.look ?? base.look,
  };
}

export function createCameraRig(camera: PerspectiveCamera): CameraRig {
  const state: ViewState = { angle: 0, zoom: 1, look: TARGET.clone() };
  const mixer = new AnimationMixer(camera);
  const lookMatrix = new Matrix4();
  const idlePoint = new Vector3();
  let current: AnimationAction | null = null;
  let outgoing: AnimationAction | null = null;
  let clips: AnimationClip[] = [];
  let active: ActivePose | null = null;
  let idleCurve: CatmullRomCurve3 | null = null;
  let idleLengths: number[] = [];
  let idleSince = 0;
  let idleActive = false;
  let directControl = false;
  let clipId = 0;

  function positionFor(view: ViewState): Vector3 {
    const distance =
      Math.max(CAMERA.minDistance, CAMERA.fitDistance / Math.min(camera.aspect, 1)) * view.zoom;
    return START_ARM.clone().applyAxisAngle(UP, view.angle).multiplyScalar(distance).add(view.look);
  }

  function quaternionFor(position: Vector3, look: Vector3): Quaternion {
    return new Quaternion().setFromRotationMatrix(lookMatrix.lookAt(position, look, UP));
  }

  function setState(view: ViewState): void {
    state.angle = view.angle;
    state.zoom = view.zoom;
    state.look.copy(view.look);
  }

  function applyView(next: Partial<ViewState>): void {
    const view = merge({ angle: state.angle, zoom: state.zoom, look: state.look.clone() }, next);
    setState(view);
    camera.position.copy(positionFor(view));
    camera.quaternion.copy(quaternionFor(camera.position, view.look));
    camera.updateMatrixWorld();
  }

  function buildIdleCurve(): CatmullRomCurve3 {
    const points: Vector3[] = [];
    for (let i = 0; i <= IDLE_SEGMENTS; i++) {
      const phase = -IDLE_AMPLITUDE + (2 * IDLE_AMPLITUDE * i) / IDLE_SEGMENTS;
      const zoom = 1 + IDLE_ZOOM * (phase / IDLE_AMPLITUDE) ** 2;
      points.push(positionFor({ angle: phase, zoom, look: TARGET }));
    }
    const curve = new CatmullRomCurve3(points, false, "catmullrom", 0.5);
    // getPointAt is arc-length parameterized; keep the authored phase -> position mapping exact.
    idleLengths = curve.getLengths(IDLE_ARC_DIVISIONS);
    return curve;
  }

  function idleU(phase: number): number {
    const scaled = MathUtils.clamp((phase + 1) / 2, 0, 1) * IDLE_ARC_DIVISIONS;
    const index = Math.min(IDLE_ARC_DIVISIONS - 1, Math.floor(scaled));
    const fraction = scaled - index;
    const distance = idleLengths[index] + (idleLengths[index + 1] - idleLengths[index]) * fraction;
    return MathUtils.clamp(distance / (idleLengths[IDLE_ARC_DIVISIONS] || 1), 0, 1);
  }

  function buildClip(pose: ActivePose): AnimationClip {
    const count = Math.max(2, Math.ceil((pose.durationMs / 1000) * SAMPLE_RATE));
    const times: number[] = [];
    const positions: number[] = [];
    const quaternions: number[] = [];

    for (let i = 0; i <= count; i++) {
      const progress = i / count;
      const view = merge(pose.start, pose.sampler(progress));
      const position = positionFor(view);
      const quaternion = quaternionFor(position, view.look);
      times.push((progress * pose.durationMs) / 1000);
      positions.push(position.x, position.y, position.z);
      quaternions.push(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    }

    clips.push(
      new AnimationClip(`camera-pose-${++clipId}`, pose.durationMs / 1000, [
        new VectorKeyframeTrack(".position", times, positions),
        new QuaternionKeyframeTrack(".quaternion", times, quaternions),
      ]),
    );
    return clips[clips.length - 1];
  }

  function clearActions(): void {
    mixer.stopAllAction();
    current = outgoing = null;
    for (const clip of clips) {
      mixer.uncacheClip(clip);
    }
    clips = [];
  }

  function play(clip: AnimationClip, time = 0, weight = 1, fade = true): void {
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.enabled = true;
    action.time = time;
    action.setEffectiveWeight(weight);
    action.play();
    if (fade) {
      if (outgoing && outgoing !== current) {
        outgoing.stop();
      }
      outgoing = current;
      if (current && current !== action && current.isScheduled()) {
        action.crossFadeFrom(current, CROSS_FADE, true);
      } else {
        action.fadeIn(CROSS_FADE);
      }
    }
    current = action;
  }

  function stopInternal(): void {
    idleActive = false;
    active = null;
    clearActions();
  }

  function rebuildActive(): void {
    if (!active || !current) {
      return;
    }
    const time = current.time;
    const weight = current.getEffectiveWeight();
    const pose = active;
    clearActions();
    play(buildClip(pose), Math.min(time, pose.durationMs / 1000), weight, false);
  }

  function update(dt: number, now: number): void {
    if (directControl) {
      return;
    }
    if (idleActive) {
      const phase = Math.sin(((now - idleSince) / 1000) * IDLE_SPEED);
      state.angle = IDLE_AMPLITUDE * phase;
      state.zoom = 1 + IDLE_ZOOM * phase * phase;
      state.look.copy(TARGET);
      camera.position.copy(idleCurve!.getPointAt(idleU(phase), idlePoint));
      camera.lookAt(TARGET);
      camera.updateMatrixWorld();
      return;
    }
    mixer.update(dt);
    camera.updateMatrixWorld();
  }

  applyView({});

  return {
    camera,
    get state() {
      return state;
    },
    setViewport(width, height) {
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      if (directControl) {
        return;
      }
      if (idleActive) {
        idleCurve = buildIdleCurve();
        update(0, performance.now());
      } else if (active) {
        rebuildActive();
      } else {
        applyView({});
      }
    },
    applyView(next) {
      directControl = false;
      idleActive = false;
      active = null;
      clearActions();
      applyView(next);
    },
    animate(durationMs, sampler, options = {}) {
      directControl = false;
      idleActive = false;
      const start: ViewState = {
        angle: state.angle,
        zoom: state.zoom,
        look: state.look.clone(),
      };
      const finalView = merge(start, sampler(1));
      if (options.reducedMotion || durationMs <= 0) {
        stopInternal();
        applyView(finalView);
        return;
      }
      active = { durationMs, sampler, start };
      setState(finalView);
      play(buildClip(active));
    },
    startIdle(now = performance.now()) {
      stopInternal();
      directControl = false;
      idleSince = now;
      idleCurve = buildIdleCurve();
      idleActive = true;
      update(0, now);
    },
    stop() {
      // Hand full camera control back to the caller (finale / reduced-motion idle).
      stopInternal();
      directControl = true;
    },
    update,
    dispose() {
      stopInternal();
    },
  };
}
