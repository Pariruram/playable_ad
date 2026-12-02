import { MathUtils, Vector3 } from "three";
import { CAMERA, TIMING } from "../config";

/** Authored camera poses played by `CameraDirector`. */
export type CameraPose = "intro" | "turn" | "tune0" | "tune1" | "tune2";

export interface PlayOptions {
  reducedMotion?: boolean;
}

/** Mutable angle/zoom/look camera space shared by every pose. */
export interface ViewState {
  angle: number;
  zoom: number;
  look: Vector3;
}

/** A pose sampler returns per-progress overrides merged onto the starting view. */
export type PoseSampler = (progress: number) => Partial<ViewState>;

export interface TunePose {
  angle: number;
  zoom: number;
  y: number;
  forward: number;
}

/** Camera-space up vector used by `applyAxisAngle` and `lookAt`. */
export const UP = new Vector3(0, 1, 0);

/** Look target at rest. */
export const TARGET = new Vector3(...CAMERA.target);

/** Normalized rest arm from `look` to the camera; never mutated. */
export const START_ARM = new Vector3(...CAMERA.startArm).normalize();

/** Azimuth of `START_ARM`, used to frame tuning stages. */
export const AZIMUTH = Math.atan2(START_ARM.x, -START_ARM.z);

/** Tuning-stage poses (stage order matches tune panel indices). */
export const TUNE_POSES: readonly TunePose[] = [
  { angle: AZIMUTH - 0.23, zoom: 0.84, y: 0.64, forward: -0.48 },
  { angle: AZIMUTH + Math.PI / 2, zoom: 1.015, y: 0.8, forward: 0 },
  { angle: Math.PI, zoom: 1, y: 0.86, forward: 0 },
];

/** Clip duration per pose (ms); FSM timing lives separately in app. */
export const POSE_DURATIONS: Record<CameraPose, number> = {
  intro: TIMING.intro,
  turn: TIMING.turn,
  tune0: TIMING.tuneStage,
  tune1: TIMING.tuneStage,
  tune2: TIMING.tuneStage,
};

// Idle orbit constants.
export const IDLE_AMPLITUDE = 0.51;
export const IDLE_SPEED = 0.67;
export const IDLE_ZOOM = 0.071;
export const IDLE_SEGMENTS = 32;
export const IDLE_ARC_DIVISIONS = 256;

/** Keyframe sampling rate for baked clips. */
export const SAMPLE_RATE = 60;

/** Cross-fade seconds between clips. */
export const CROSS_FADE = 0.12;

/** Smoothstep. */
export function smooth(value: number): number {
  const t = MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export function merge(base: ViewState, patch: Partial<ViewState>): ViewState {
  return {
    angle: patch.angle ?? base.angle,
    zoom: patch.zoom ?? base.zoom,
    look: patch.look ?? base.look,
  };
}
