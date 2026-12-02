import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from "three";
import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { gameBus } from "../../app/events";
import type { EventBus } from "../../app/events";
import { isTouchDevice } from "../../core/device";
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
/** Cap raycasts per frame so touch coalescing cannot block the main thread. */
const MAX_POINTS_PER_FRAME = 24;
/** Keep the pending screen queue bounded; decimate instead of growing without limit. */
const MAX_PENDING = 96;

type ViewWash = {
  measure(camera: PerspectiveCamera): number;
  measureAsync(camera: PerspectiveCamera): Promise<number>;
  warmup(camera: PerspectiveCamera): Promise<void>;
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
  /** Compile wash shaders (washer scene) before the first frame. */
  warmup(renderer: WebGLRenderer): Promise<void>;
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
  const { renderer, scene, camera, body, car, hud, isWashing, reducedMotion } = options;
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
    size: 256,
    atlasPad: 1.4,
    allowSubtexel: true,
    ...dirtTextures,
  });
  const view: ViewWash = createViewWash(renderer, body, car, dirt, {
    size: isTouchDevice() ? 96 : 144,
  });
  const fx: WashFx = createWashFx(scene, camera, hud, !isTouchDevice());
  const meter: WashMeter = createWashMeter(hud.tracker);

  const raycaster = new Raycaster();
  const pointer = new Vector2();

  /** Coarse convex proxy for stroke picking; exact body triangles are unnecessary for dirt. */
  function createHitProxy(mesh: Mesh): Mesh | null {
    const position = mesh.geometry.getAttribute("position");
    if (!position || position.count < 4) {
      return null;
    }
    const stride = Math.max(1, Math.ceil(position.count / 512));
    const points: Vector3[] = [];
    for (let index = 0; index < position.count; index += stride) {
      points.push(new Vector3(position.getX(index), position.getY(index), position.getZ(index)));
    }
    if (points.length < 4) {
      return null;
    }
    try {
      const proxy = new Mesh(new ConvexGeometry(points), new MeshBasicMaterial());
      proxy.visible = false;
      proxy.frustumCulled = false;
      mesh.add(proxy);
      mesh.updateWorldMatrix(true, false);
      return proxy;
    } catch {
      return null;
    }
  }

  const hitProxy = createHitProxy(body);
  const hitTarget: Mesh = hitProxy ?? body;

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
  let pending: ScreenPoint[] = [];
  let measuring = false;
  let readingToken = 0;
  let disposed = false;

  function setProgress(value: number): void {
    display = value;
    meter.set(value, !reducedMotion());
    bus.emit("wash:progress", { value, side });
  }

  function rayHit(x: number, y: number): Vector3 | null {
    // The canvas is a fixed full-window layer; avoid a layout read (`getBoundingClientRect`) per point.
    const width = globalThis.innerWidth || 1;
    const height = globalThis.innerHeight || 1;
    pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(hitTarget, false)[0]?.point ?? null;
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
    applyScore(view.measure(camera));
    return lastScore;
  }

  function applyScore(score: number): void {
    lastScore = score;
    const mapped = mapWashProgress(lastScore, baseline, display, side);
    if (mapped.complete) {
      finishStroke();
      queue = [];
      pending = [];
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
  }

  function startRead(): void {
    if (measuring) {
      needsRead = true;
      return;
    }
    measuring = true;
    const token = ++readingToken;
    void view
      .measureAsync(camera)
      .then((score) => {
        measuring = false;
        if (!disposed && token === readingToken && isWashing()) {
          applyScore(score);
        }
      })
      .catch(() => {
        measuring = false;
        if (!disposed && token === readingToken && isWashing()) {
          // Older WebGL2 implementations lack async readback; fall back once to the sync path.
          applyScore(view.measure(camera));
        }
      });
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
        needsRead = true;
      }
    },

    turnStarted() {
      // app keeps `turnAt`; no wash state changes on turn request.
    },

    turnEnded(now) {
      side = 1;
      pending = [];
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
      pending = [];
    },

    strokeMove(points) {
      if (intro) {
        return;
      }
      for (const point of points) {
        pending.push(point);
      }
      if (pending.length > MAX_PENDING) {
        const stride = Math.ceil(pending.length / MAX_PENDING);
        const kept: ScreenPoint[] = [];
        for (let index = 0; index < pending.length; index += stride) {
          kept.push(pending[index]);
        }
        const last = pending[pending.length - 1];
        if (kept[kept.length - 1] !== last) {
          kept.push(last);
        }
        pending = kept;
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
      if (washing && pending.length) {
        const batch = pending.splice(0, MAX_POINTS_PER_FRAME);
        for (const point of batch) {
          stage(point[0], point[1]);
        }
      } else if (!washing) {
        pending = [];
      }
      if (washing && queue.length) {
        dirt.dab(queue, RADIUS, HARDNESS);
        queue = [];
        edited = true;
      }
      if (washing && (needsRead || (edited && now - lastRead > READBACK_MS))) {
        needsRead = false;
        edited = false;
        lastRead = now;
        startRead();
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
      meter.render(renderer);
    },

    warmup(renderer) {
      return Promise.all([dirt.warmup(renderer), view.warmup(camera), fx.warmup(renderer)]).then(
        () => undefined,
      );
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
      pending = [];
      readingToken++;
      measuring = false;
      dirt.reset();
    },

    dispose() {
      disposed = true;
      readingToken++;
      if (hitProxy) {
        body.remove(hitProxy);
        hitProxy.geometry.dispose();
        (hitProxy.material as MeshBasicMaterial).dispose();
      }
      dirt.dispose();
      dirtTextures.dispose();
      fx.dispose();
      meter.dispose();
    },
  };

  return washStage;
}
