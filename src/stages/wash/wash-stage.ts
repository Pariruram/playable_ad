import { Raycaster, Vector2 } from "three";
import type { Mesh, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { gameBus } from "../../app/events";
import type { EventBus } from "../../app/events";
import { ENOUGH, mapWashProgress } from "../../core/progress";
import type { ScreenPoint } from "../../input/stroke-input";
import type { Stage } from "../../types";
import type { Hud } from "../../ui/hud";
import { createWashMeter } from "../../ui/wash-meter";
import type { WashMeter } from "../../ui/wash-meter";
import { loadAtlasCoverage } from "./atlas";
import { createSurfaceDirt, makeDirtTextures } from "./surface-dirt";
import type { DirtTextures } from "./surface-dirt";
import { createViewWash } from "./view-wash";
import { createWashFx } from "./wash-fx";
import type { WashFx } from "./wash-fx";

/** Brush radius in mesh-local units. */
const RADIUS = 0.57;
/** Brush hardness. */
const HARDNESS = 0.69;
/** Screen-readback cadence (ms) when edited. */
const READBACK_MS = 330;

type ViewWash = {
  measure(camera: PerspectiveCamera): number;
  sweep(camera: PerspectiveCamera): void;
};

export interface WashStageOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** Hero body mesh (raycast + dirt surface). */
  body: Mesh;
  /** Whole car root (view-wash occlusion proxies). */
  car: Object3D;
  /** Canvas for screen->NDC conversion. */
  canvas: HTMLElement;
  /** HUD root (wash-fx elements) + tracker (wash meter). */
  hud: Hud;
  /** Live `flow.isWashing()`. */
  isWashing: () => boolean;
  /** Live prefers-reduced-motion. */
  reducedMotion: () => boolean;
  /** Live `flow.state === "idle"`. */
  idle?: () => boolean;
  /** Live stroke active (`StrokeInput.active !== null`). */
  strokeActive?: () => boolean;
  /** Live stroke screen (`StrokeInput.lastScreen`). */
  strokeScreen?: () => [number, number] | null;
  /** Event bus; defaults to the app-wide `gameBus`. */
  bus?: EventBus;
}

export interface WashStage extends Stage {
  readonly display: number;
  readonly lastScore: number;
  /** Pointer/keyboard-driven intro started (`Stage.enter` aliases this). */
  beginIntro(): void;
  /** Intro elapsed: apply first screen point; `pointerHeld` keeps impact. */
  introDone(firstScreen: ScreenPoint | null, pointerHeld: boolean): void;
  /** A washable turn was requested (app dispatches `turn`). */
  turnStarted(now: number): void;
  /** Turning finished: app dispatches `turnDone` first. */
  turnEnded(now: number): void;
  strokeStart(): void;
  strokeMove(points: ScreenPoint[]): void;
  strokeEnd(): void;
  /** Force next readback (e.g. resize). */
  invalidateRead(): void;
  readScore(): number;
  /** Dev/debug: paint a grid of local points and read back. */
  paintView(stride?: number): number;
  update(dt: number, now: number, isWashing?: boolean): void;
  render(renderer: WebGLRenderer): void;
  reset(): void;
  dispose(): void;
}

/**
 * Wash domain owner: dirt surface + view coverage + wash fx + meter, stroke staging (local
 * conversion, `RADIUS*0.23` interpolation, queue), `side/baseline/display/lastScore/needsRead/
 * edited/lastRead`, scoring via `mapWashProgress`, 330 ms readback cadence, `ENOUGH` completion,
 * `wash.sweep`, `dirt.finish`, `fx.celebration`. Emits `wash:progress`/`wash:half`/`wash:done`
 * (and `audio:cue`) on `gameBus`; no per-frame events.
 */
export async function createWashStage(options: WashStageOptions): Promise<WashStage> {
  const { renderer, scene, camera, body, car, canvas, hud, isWashing, reducedMotion } = options;
  const bus = options.bus ?? gameBus;
  const idle = options.idle ?? (() => false);
  const strokeActive = options.strokeActive ?? (() => false);
  const strokeScreen = options.strokeScreen ?? (() => null);

  const atlasCoverage = await loadAtlasCoverage();
  const dirtTextures: DirtTextures = makeDirtTextures();
  const dirt = createSurfaceDirt({
    renderer,
    mesh: body,
    uvChannel: "uv1",
    coverage: atlasCoverage,
    atlasPad: 1.4,
    allowSubtexel: true,
    ...dirtTextures,
  });
  const view: ViewWash = createViewWash(renderer, body, car, dirt);
  const fx: WashFx = createWashFx(scene, camera, hud);
  const meter: WashMeter = createWashMeter(hud.tracker);

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  let intro = false;
  let side: 0 | 1 = 0;
  let baseline = 0;
  let display = 0;
  let lastScore = 0;
  let needsRead = false;
  let edited = false;
  let lastRead = 0;
  let prevHit: Vector3 | null = null;
  let impact: Vector3 | null = null;
  let queue: Vector3[] = [];

  function setProgress(value: number): void {
    display = value;
    meter.set(value, !reducedMotion());
    bus.emit("wash:progress", { value, side });
  }

  function rayHit(x: number, y: number): Vector3 | null {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((x - bounds.left) / bounds.width) * 2 - 1,
      1 - ((y - bounds.top) / bounds.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(body, false)[0]?.point ?? null;
  }

  /** Screen point -> mesh-local; interpolate `RADIUS*0.23`; push to queue; track impact. */
  function stage(x: number, y: number): void {
    const hit = rayHit(x, y);
    if (!hit) {
      prevHit = null;
      impact = null;
      return;
    }
    impact = hit;
    const local = body.worldToLocal(hit.clone());
    if (prevHit) {
      const distance = prevHit.distanceTo(local);
      if (distance < RADIUS * 1.4) {
        const count = Math.max(1, Math.ceil(distance / (RADIUS * 0.23)));
        for (let index = 1; index < count; index++) {
          queue.push(prevHit.clone().lerp(local, index / count));
        }
      }
    }
    queue.push(local);
    prevHit = local;
  }

  function finishStroke(): void {
    prevHit = null;
    impact = null;
    needsRead = true;
  }

  function readScore(): number {
    if (!isWashing()) {
      return lastScore;
    }
    lastScore = view.measure(camera);
    const mapped = mapWashProgress(lastScore, baseline, display, side);
    if (mapped.complete) {
      finishStroke();
      queue = [];
      view.sweep(camera);
      if (side === 0) {
        setProgress(mapped.progress);
        bus.emit("wash:half", {});
      } else {
        dirt.finish();
        setProgress(mapped.progress);
        fx.celebration();
        bus.emit("wash:done", {});
      }
    } else {
      setProgress(mapped.progress);
    }
    return lastScore;
  }

  const washStage: WashStage = {
    get display() {
      return display;
    },
    get lastScore() {
      return lastScore;
    },

    beginIntro() {
      intro = true;
    },

    enter() {
      intro = true;
    },

    introDone(firstScreen, pointerHeld) {
      intro = false;
      prevHit = null;
      if (firstScreen) {
        stage(firstScreen[0], firstScreen[1]);
        if (!pointerHeld) {
          impact = null;
        }
      }
      needsRead = true;
    },

    turnStarted() {
      // app keeps `turnAt`; no wash state changes on turn request.
    },

    turnEnded(now) {
      side = 1;
      baseline = view.measure(camera);
      lastScore = baseline;
      lastRead = now;
      setProgress(50);
      if (baseline >= ENOUGH) {
        readScore();
      }
    },

    strokeStart() {
      prevHit = null;
      impact = null;
    },

    strokeMove(points) {
      if (intro) {
        return;
      }
      for (const point of points) {
        stage(point[0], point[1]);
      }
    },

    strokeEnd() {
      prevHit = null;
      impact = null;
      needsRead = true;
    },

    invalidateRead() {
      needsRead = true;
    },

    exit() {
      intro = false;
      prevHit = null;
      impact = null;
      queue = [];
      needsRead = false;
      edited = false;
    },

    readScore,

    paintView(stride = 34) {
      const points: Vector3[] = [];
      for (let y = 0; y < innerHeight; y += stride) {
        for (let x = 0; x < innerWidth; x += stride) {
          const hit = rayHit(x, y);
          if (hit) {
            points.push(body.worldToLocal(hit.clone()));
          }
        }
      }
      dirt.dab(points, RADIUS, HARDNESS);
      return readScore();
    },

    update(_dt, now, washingOverride) {
      const washing = washingOverride ?? isWashing();
      meter.update(now);
      if (washing && queue.length) {
        dirt.dab(queue, RADIUS, HARDNESS);
        queue = [];
        edited = true;
      }
      if (washing && (needsRead || (edited && now - lastRead > READBACK_MS))) {
        needsRead = false;
        edited = false;
        lastRead = now;
        readScore();
      }
      // `washerVisible` re-reads live `isWashing()` (readback can end a side mid-frame).
      const washNow = isWashing();
      const active = strokeActive();
      const washerVisible = washNow || intro || idle();
      fx.frame(
        now,
        washerVisible,
        impact,
        washNow && active,
        strokeScreen(),
        washerVisible && !active,
      );
    },

    render(renderer) {
      fx.render(renderer);
    },

    reset() {
      side = 0;
      baseline = 0;
      display = 0;
      lastScore = 0;
      needsRead = false;
      edited = false;
      lastRead = 0;
      prevHit = null;
      impact = null;
      queue = [];
      dirt.reset();
    },

    dispose() {
      dirt.dispose();
      dirtTextures.dispose();
      fx.dispose();
      meter.dispose();
    },
  };

  return washStage;
}
