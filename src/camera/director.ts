import {
  AnimationClip,
  AnimationMixer,
  CatmullRomCurve3,
  LoopOnce,
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import type { AnimationAction } from "three";
import { CAMERA } from "../config";
import {
  CROSS_FADE,
  IDLE_AMPLITUDE,
  IDLE_ARC_DIVISIONS,
  IDLE_SEGMENTS,
  IDLE_SPEED,
  IDLE_ZOOM,
  POSE_DURATIONS,
  SAMPLE_RATE,
  START_ARM,
  TARGET,
  TUNE_POSES,
  UP,
  merge,
  smooth,
} from "./poses";
import type { CameraPose, PlayOptions, PoseSampler, ViewState } from "./poses";

interface ActivePose {
  name: CameraPose;
  durationMs: number;
  sampler: PoseSampler;
  start: ViewState;
}

/** Keep portrait/phone cameras below the garage roof (roof slab at y=7.55). */
const ARM_HEIGHT_MAX = 4.2;

function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Single owner of camera choreography: pose, look target, viewport, mixer
 * clips and idle orbit. Finale takes direct control after `stop()`.
 */
export class CameraDirector {
  readonly camera: PerspectiveCamera;
  readonly look: Vector3;

  private angle = 0;
  private zoom = 1;
  private mixer: AnimationMixer;
  private lookMatrix = new Matrix4();
  private idlePoint = new Vector3();
  private current: AnimationAction | null = null;
  private outgoing: AnimationAction | null = null;
  private clips: AnimationClip[] = [];
  private active: ActivePose | null = null;
  private idleCurve: CatmullRomCurve3 | null = null;
  private idleLengths: number[] = [];
  private idleSince = 0;
  private idleActive = false;
  private directControl = false;
  // (mixer keys actions by clip uuid; clip name == pose name)

  constructor() {
    this.camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
    this.look = TARGET.clone();
    this.mixer = new AnimationMixer(this.camera);
    this.applyView({});
  }

  /** Update camera aspect; preserves the current pose or restarts the active clip without jumps. */
  setViewport(width: number, height: number): void {
    const aspect = width / Math.max(height, 1);
    // Quality changes only alter the drawing-buffer ratio, not the CSS viewport. Avoid rebuilding
    // the active clip/idle orbit for an identical aspect, which otherwise causes a visible one-frame
    // camera shift.
    if (Math.abs(this.camera.aspect - aspect) < 1e-4) {
      return;
    }
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.directControl) {
      return;
    }
    if (this.idleActive) {
      this.idleCurve = this.buildIdleCurve();
      this.update(0, performance.now());
    } else if (this.active) {
      this.rebuildActive();
    } else {
      this.applyView({});
    }
  }

  /** Start the idle orbit; reduced motion applies the rest pose instantly. */
  startIdle(now = performance.now()): void {
    this.stopInternal();
    this.directControl = false;
    if (prefersReducedMotion()) {
      this.applyView({ angle: 0, zoom: 1, look: this.look });
      return;
    }
    this.idleSince = now;
    this.idleCurve = this.buildIdleCurve();
    this.idleActive = true;
    this.update(0, now);
  }

  /** Play an authored pose; reduced motion applies the final pose instantly. */
  play(name: CameraPose, options: PlayOptions = {}): void {
    const reducedMotion = options.reducedMotion ?? false;
    const start: ViewState = { angle: this.angle, zoom: this.zoom, look: this.look.clone() };
    const sampler = this.poseSampler(name, start, reducedMotion);
    const durationMs = POSE_DURATIONS[name];
    this.directControl = false;
    this.idleActive = false;
    const finalView = merge(start, sampler(1));
    if (reducedMotion || durationMs <= 0) {
      this.stopInternal();
      this.applyView(finalView);
      return;
    }
    this.active = { name, durationMs, sampler, start };
    this.setState(finalView);
    this.playClip(this.buildClip(this.active), 0, 1, true);
  }

  /** Hand full camera control back to the caller (finale); mixer stops. */
  stop(): void {
    this.stopInternal();
    this.directControl = true;
  }

  update(dt: number, now: number): void {
    if (this.directControl) {
      return;
    }
    if (this.idleActive) {
      const phase = Math.sin(((now - this.idleSince) / 1000) * IDLE_SPEED);
      this.angle = IDLE_AMPLITUDE * phase;
      this.zoom = 1 + IDLE_ZOOM * phase * phase;
      this.look.copy(TARGET);
      this.camera.position.copy(this.idleCurve!.getPointAt(this.idleU(phase), this.idlePoint));
      this.camera.lookAt(TARGET);
      this.camera.updateMatrixWorld();
      return;
    }
    this.mixer.update(dt);
    this.camera.updateMatrixWorld();
  }

  dispose(): void {
    this.stopInternal();
    this.mixer.uncacheRoot(this.camera);
  }

  // ---- pose samplers (authored choreography) ----

  private poseSampler(name: CameraPose, start: ViewState, reducedMotion: boolean): PoseSampler {
    if (name === "intro") {
      return (progress) => {
        const eased = smooth(progress);
        return {
          angle: start.angle * (1 - eased),
          zoom: MathUtils.lerp(start.zoom, 1, eased),
          look: start.look,
        };
      };
    }
    if (name === "turn") {
      return (progress) => {
        const eased = smooth(progress);
        const pull =
          progress < 0.78 ? 0.255 * Math.pow(Math.sin((Math.PI * progress) / 0.78), 1.24) : 0;
        const bumpProgress = MathUtils.clamp((progress - 0.75) / 0.25, 0, 1);
        const bump =
          reducedMotion || progress === 1
            ? 0
            : -0.088 *
              Math.sin(bumpProgress * Math.PI * 2.15) *
              (1 - bumpProgress) *
              (1 - bumpProgress * 0.27);
        return {
          angle: Math.PI * eased,
          zoom: reducedMotion || progress === 1 ? 1 : 1 + pull + bump,
          look: start.look,
        };
      };
    }
    const tune = TUNE_POSES[Number(name.slice(4))];
    const fromAngle = start.angle;
    const fromZoom = start.zoom;
    const fromLook = start.look.clone();
    const delta =
      MathUtils.euclideanModulo(tune.angle - fromAngle + Math.PI, Math.PI * 2) - Math.PI;
    return (progress) => {
      const eased = smooth(progress);
      return {
        angle: progress === 1 ? tune.angle : fromAngle + delta * eased,
        zoom: MathUtils.lerp(fromZoom, tune.zoom, eased),
        look: new Vector3(
          0,
          MathUtils.lerp(fromLook.y, tune.y, eased),
          MathUtils.lerp(fromLook.z, tune.forward, eased),
        ),
      };
    };
  }

  // ---- view application (angle/zoom/look -> camera) ----

  private positionFor(view: ViewState): Vector3 {
    const distance =
      Math.max(CAMERA.minDistance, CAMERA.fitDistance / Math.min(this.camera.aspect, 1)) *
      view.zoom;
    // Portrait screens pull the camera far back; scaling Y with distance would put it above the
    // garage roof. Keep the authored desktop elevation and extend only the horizontal arm.
    const armY = Math.min(START_ARM.y * distance, ARM_HEIGHT_MAX);
    const horizontal = Math.sqrt(Math.max(distance * distance - armY * armY, 0));
    return new Vector3(START_ARM.x, 0, START_ARM.z)
      .normalize()
      .multiplyScalar(horizontal)
      .setY(armY)
      .applyAxisAngle(UP, view.angle)
      .add(view.look);
  }

  private quaternionFor(position: Vector3, look: Vector3): Quaternion {
    return new Quaternion().setFromRotationMatrix(this.lookMatrix.lookAt(position, look, UP));
  }

  private setState(view: ViewState): void {
    this.angle = view.angle;
    this.zoom = view.zoom;
    this.look.copy(view.look);
  }

  private applyView(next: Partial<ViewState>): void {
    const view = merge({ angle: this.angle, zoom: this.zoom, look: this.look.clone() }, next);
    this.setState(view);
    this.camera.position.copy(this.positionFor(view));
    this.camera.quaternion.copy(this.quaternionFor(this.camera.position, view.look));
    this.camera.updateMatrixWorld();
  }

  // ---- idle curve ----

  private buildIdleCurve(): CatmullRomCurve3 {
    const points: Vector3[] = [];
    for (let i = 0; i <= IDLE_SEGMENTS; i++) {
      const phase = -IDLE_AMPLITUDE + (2 * IDLE_AMPLITUDE * i) / IDLE_SEGMENTS;
      const zoom = 1 + IDLE_ZOOM * (phase / IDLE_AMPLITUDE) ** 2;
      points.push(this.positionFor({ angle: phase, zoom, look: TARGET }));
    }
    const curve = new CatmullRomCurve3(points, false, "catmullrom", 0.5);
    // getPointAt is arc-length parameterized; keep the authored phase -> position mapping exact.
    this.idleLengths = curve.getLengths(IDLE_ARC_DIVISIONS);
    return curve;
  }

  private idleU(phase: number): number {
    const scaled = MathUtils.clamp((phase + 1) / 2, 0, 1) * IDLE_ARC_DIVISIONS;
    const index = Math.min(IDLE_ARC_DIVISIONS - 1, Math.floor(scaled));
    const fraction = scaled - index;
    const distance =
      this.idleLengths[index] + (this.idleLengths[index + 1] - this.idleLengths[index]) * fraction;
    return MathUtils.clamp(distance / (this.idleLengths[IDLE_ARC_DIVISIONS] || 1), 0, 1);
  }

  // ---- AnimationMixer clip plumbing ----

  private buildClip(pose: ActivePose): AnimationClip {
    const count = Math.max(2, Math.ceil((pose.durationMs / 1000) * SAMPLE_RATE));
    const times: number[] = [];
    const positions: number[] = [];
    const quaternions: number[] = [];

    for (let i = 0; i <= count; i++) {
      const progress = i / count;
      const view = merge(pose.start, pose.sampler(progress));
      const position = this.positionFor(view);
      const quaternion = this.quaternionFor(position, view.look);
      times.push((progress * pose.durationMs) / 1000);
      positions.push(position.x, position.y, position.z);
      quaternions.push(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    }

    this.clips.push(
      new AnimationClip(pose.name, pose.durationMs / 1000, [
        new VectorKeyframeTrack(".position", times, positions),
        new QuaternionKeyframeTrack(".quaternion", times, quaternions),
      ]),
    );
    return this.clips[this.clips.length - 1];
  }

  private clearActions(): void {
    this.mixer.stopAllAction();
    this.current = this.outgoing = null;
    for (const clip of this.clips) {
      this.mixer.uncacheClip(clip);
    }
    this.clips = [];
  }

  private playClip(clip: AnimationClip, time = 0, weight = 1, fade = true): void {
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.enabled = true;
    action.time = time;
    action.setEffectiveWeight(weight);
    action.play();
    if (fade) {
      if (this.outgoing && this.outgoing !== this.current) {
        this.outgoing.stop();
      }
      this.outgoing = this.current;
      if (this.current && this.current !== action && this.current.isScheduled()) {
        action.crossFadeFrom(this.current, CROSS_FADE, true);
      } else {
        action.fadeIn(CROSS_FADE);
      }
    }
    this.current = action;
  }

  private stopInternal(): void {
    this.idleActive = false;
    this.active = null;
    this.clearActions();
  }

  private rebuildActive(): void {
    if (!this.active || !this.current) {
      return;
    }
    const time = this.current.time;
    const weight = this.current.getEffectiveWeight();
    const pose = this.active;
    this.clearActions();
    this.playClip(this.buildClip(pose), Math.min(time, pose.durationMs / 1000), weight, false);
  }
}
