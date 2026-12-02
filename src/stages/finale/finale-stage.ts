import { MathUtils, Vector3 } from "three";
import type { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene } from "three";
import { gameBus } from "../../app/events";
import type { EventBus } from "../../app/events";
import type { AudioPort } from "../../audio/audio";
import { TIMING } from "../../config";
import type { Garage } from "../../entities/garage";
import type { Stage } from "../../types";
import { createEndCardView } from "./end-card-view";
import { createFinaleLighting } from "./lighting";
import { nightRoad } from "./night-road";
import { createFinaleSmoke } from "./smoke";

const clamp = (value: number) => MathUtils.clamp(value, 0, 1);
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

/** Camera `far` during finale (night road reaches `z - 234`, restores on `exit`/`dispose`). */
const CAMERA_FAR = 205;
/** Road chunk length; `z = -(distance % CHUNK)`. */
const CHUNK = 234;

// Timeline (seconds since `start`).
const GATE_CLOSE_TIME = 1.13;
const GARAGE_HIDE_TIME = 1.33;
const GARAGE_OPEN_START = 0.18;
const GARAGE_OPEN_SPAN = 1.12;
const CAMERA_BLEND_SPAN = 0.93;
const SPEED_BLEND_SPAN = 1.45;
const CRUISE_START = 3.5;
const CRUISE_SPAN = 1.2;
const GARAGE_HIDE_DISTANCE = 66;
const SCREECH_TIME = 1.13;
const END_TIME_S = TIMING.finale / 1000;

// Distance curve.
const DIST_ACCEL = 5.55;
const DIST_ACCEL_SPAN = 2.8;
const DIST_CRUISE = 25;
const MAX_SPEED = 11.1;
const SPEED_CAP = 30;

// Outside smoothing.
const OUTSIDE_OFFSET = 9;
const OUTSIDE_SPAN = 8;

// Camera path + shake + look.
const AZIMUTH_BASE = 0.19;
const AZIMUTH_SPEED = 0.075;
const CAMERA_DISTANCE = 6.45;
const CAMERA_DISTANCE_SPEED = 0.75;
const CAMERA_HEIGHT = 2.52;
const CAMERA_HEIGHT_SPEED = 0.36;
const CAMERA_HEIGHT_BOB = 0.034;
const CAMERA_HEIGHT_BOB_RATE = 0.26;
const DRIFT_RATE = 0.034;
const DRIFT_AMPLITUDE = 0.27;
const CAMERA_DRIFT_FOLLOW = 0.65;
const SHAKE_TIME = 1.33;
const SHAKE_RATE = 60;
const SHAKE_AMPLITUDE = 0.022;
const SHAKE_PHASE = 1.33;
const LOOK_HEIGHT = 1.29;
const LOOK_FORWARD = 0.97;
const CAM_TARGET_DRIFT = 0.75;

// `dt` clamp.
const MAX_DT = 0.055;

// Screech / jingle cues (routed through `audio:cue`; `src/audio` untouched).
const SCREECH_ID = "tire_screech";
const SCREECH_VOLUME = 0.53;
const SCREECH_RATE = 1.03;
const JINGLE_ID = "win_jingle";
const JINGLE_VOLUME = 0.38;

export interface FinaleStageOptions {
  scene: Scene;
  camera: PerspectiveCamera;
  car: Group;
  roll(distance: number): void;
  garage: Garage;
  key: DirectionalLight;
  rim: DirectionalLight;
  hemi: HemisphereLight;
  audio: AudioPort;
  host: HTMLElement;
  onEnd?(): void;
  /** Event bus; defaults to the app-wide `gameBus`. */
  bus?: EventBus;
}

export interface FinaleState {
  running: boolean;
  done: boolean;
  gate: number;
  position: number;
  distance: number;
  lap: number;
  smoke: number;
  ctaVisible: boolean;
}

export interface FinaleStage extends Stage {
  /** Begin finale at `time` (ms); optional `look` seeds `aimFrom`. Idempotent. */
  start(time: number, look?: Vector3): void;
  /** Stage adapter: `start(performance.now())`. */
  enter(): void;
  /** Advance to `now` (ms); `dt` is unused but kept for the `Stage` contract. */
  update(dt: number, now: number): void;
  /** Leave finale: hide road/end-card, reset smoke, restore lighting + `camera.far`. */
  exit(): void;
  /** Full reset to constructed state (also `exit()`). */
  reset(): void;
  /** `exit()` + dispose owned GPU/DOM + restore everything. Never disposes app-owned scene. */
  dispose(): void;
  /** `__ad.finale` shape. */
  state(): FinaleState;
}

/**
 * Finale controller. Owns `begin/done/screeched/distance`, `from`/`aimFrom`, camera
 * path/shake/drift/lookAt, garage open/shadow, car z/drift, wheel `roll`, lighting apply,
 * audio rev/unlock/garage/cruise, night road, smoke, end-card, `TIMING.finale` end order.
 *
 * `audio.unlock/garage/rev/cruise` stay direct `AudioPort` calls; `tire_screech`/`win_jingle`
 * go through `audio:cue`. Never touches `src/audio`.
 */
export function createFinaleStage({
  scene,
  camera,
  car,
  roll,
  garage,
  key,
  rim,
  hemi,
  audio,
  host,
  onEnd,
  bus = gameBus,
}: FinaleStageOptions): FinaleStage {
  const road = nightRoad(scene);
  road.setVisible(false);
  const endCard = createEndCardView(host, bus);
  const smoke = createFinaleSmoke(scene);
  const lighting = createFinaleLighting(scene, key, rim, hemi);

  let begin = 0;
  let last = 0;
  let done = false;
  let screeched = false;
  let distance = 0;
  const from = new Vector3();
  const aimFrom = new Vector3(0, 0.86, 0);
  const camTarget = new Vector3();
  const desired = new Vector3();

  const originalFar = camera.far;
  let disposed = false;

  function start(time: number, look?: Vector3): void {
    if (begin || disposed) {
      return;
    }
    road.setVisible(true);
    begin = time;
    last = time;
    from.copy(camera.position);
    if (look) {
      aimFrom.copy(look);
    }
    camera.far = CAMERA_FAR;
    camera.updateProjectionMatrix();
    audio.unlock();
    audio.garage(true);
  }

  function enter(): void {
    start(performance.now());
  }

  function update(_dt: number, now: number): void {
    if (!begin || disposed) {
      return;
    }
    const time = (now - begin) / 1000;
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    const u = Math.max(0, time - GATE_CLOSE_TIME);
    const v = Math.min(u, DIST_ACCEL_SPAN);
    distance = DIST_ACCEL * v * v + Math.max(0, u - DIST_ACCEL_SPAN) * DIST_CRUISE;
    const z = -(distance % CHUNK);
    const speed = Math.min(v * MAX_SPEED, SPEED_CAP);
    const cameraBlend = smooth(time / CAMERA_BLEND_SPAN);
    const speedBlend = smooth(u / SPEED_BLEND_SPAN);
    const outside = smooth((distance - OUTSIDE_OFFSET) / OUTSIDE_SPAN);
    const cruise = smooth((time - CRUISE_START) / CRUISE_SPAN);
    const drift = cruise * Math.sin(distance * DRIFT_RATE) * DRIFT_AMPLITUDE;

    garage.open(smooth((time - GARAGE_OPEN_START) / GARAGE_OPEN_SPAN));
    if (time > GARAGE_HIDE_TIME) {
      audio.garage(false);
    }
    garage.set.visible = distance < GARAGE_HIDE_DISTANCE;
    road.advance(distance, z);
    car.position.set(drift, 0, z);
    garage.shadow.position.z = z;
    roll(distance);

    const azimuth = MathUtils.lerp(
      Math.atan2(from.x, from.z),
      AZIMUTH_BASE - AZIMUTH_SPEED * speedBlend,
      cameraBlend,
    );
    const startDistance = Math.hypot(from.x, from.z);
    const distanceFromCar = MathUtils.lerp(
      startDistance,
      CAMERA_DISTANCE + speedBlend * CAMERA_DISTANCE_SPEED,
      cameraBlend,
    );
    desired.set(
      Math.sin(azimuth) * distanceFromCar + drift * CAMERA_DRIFT_FOLLOW,
      MathUtils.lerp(from.y, CAMERA_HEIGHT + CAMERA_HEIGHT_SPEED * speedBlend, cameraBlend) +
        Math.sin(distance * CAMERA_HEIGHT_BOB_RATE) * cruise * CAMERA_HEIGHT_BOB,
      z + Math.cos(azimuth) * distanceFromCar,
    );
    camera.position.copy(desired);
    if (time < SHAKE_TIME) {
      camera.position.x +=
        Math.sin(time * SHAKE_RATE) * SHAKE_AMPLITUDE * Math.sin((time / SHAKE_PHASE) * Math.PI);
    }
    camTarget.set(
      drift * CAM_TARGET_DRIFT,
      MathUtils.lerp(aimFrom.y, LOOK_HEIGHT, cameraBlend),
      z + MathUtils.lerp(aimFrom.z, -LOOK_FORWARD, cameraBlend),
    );
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();

    lighting.apply(outside);

    audio.rev(time, speed);
    if (time > SCREECH_TIME && !screeched) {
      screeched = true;
      bus.emit("audio:cue", { id: SCREECH_ID, volume: SCREECH_VOLUME, rate: SCREECH_RATE });
    }

    smoke.emit(time, dt, z);
    smoke.update(dt, camera);

    if (time >= END_TIME_S && !done) {
      done = true;
      endCard.show();
      audio.cruise();
      bus.emit("audio:cue", { id: JINGLE_ID, volume: JINGLE_VOLUME });
      onEnd?.();
    }
  }

  /** Shared restore path: road off, end-card off, smoke cleared, lighting + `camera.far`. */
  function restoreScene(): void {
    road.setVisible(false);
    endCard.hide();
    smoke.reset();
    lighting.restore();
    camera.far = originalFar;
    camera.updateProjectionMatrix();
  }

  function exit(): void {
    begin = 0;
    last = 0;
    restoreScene();
  }

  function reset(): void {
    exit();
    done = false;
    screeched = false;
    distance = 0;
    from.set(0, 0, 0);
    aimFrom.set(0, 0.86, 0);
    road.reset();
    road.setVisible(false);
    smoke.reset();
    endCard.hide();
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    exit(); // clears `begin` + restores scene lighting/fog/`camera.far` + road/end-card/smoke
    road.dispose();
    smoke.dispose();
    endCard.dispose();
  }

  function state(): FinaleState {
    return {
      running: Boolean(begin),
      done,
      gate: garage.gate.position.y,
      position: car.position.z,
      distance,
      lap: Math.floor(distance / CHUNK),
      smoke: smoke.count,
      ctaVisible: endCard.visible,
    };
  }

  return { start, enter, update, exit, reset, dispose, state };
}
