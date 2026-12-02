import type {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLCubeRenderTarget,
  WebGLRenderer,
} from "three";
import type { AdPort } from "../types";
import type { AudioPort } from "../audio/audio";
import type { CameraDirector } from "../camera/director";
import { createFinaleStage } from "../stages/finale/finale-stage";
import { createTuneStage } from "../stages/tune/tune-stage";
import { createWashStage } from "../stages/wash/wash-stage";
import type { Hero } from "../entities/car";
import type { Garage } from "../entities/garage";
import type { Flow } from "../core/fsm";
import type { RendererHandle } from "../core/renderer";
import type { Hud } from "../ui/hud";
import { installDebug } from "./debug";
import { gameBus } from "./events";
import type { EventBus } from "./events";
import { createFlowController } from "./flow";
import { createInputRouter } from "./input";
import { createViewport } from "./viewport";
import { wireGameEvents } from "./wiring";
import { createLoop } from "../core/loop";
import { createLifecycle } from "../ad/lifecycle";

export interface App {
  readonly ready: Promise<void>;
  start(): void;
  dispose(): void;
}

/** Constructed platform (renderer, scene, lights, hero, ad, HUD, FSM). */
export interface GamePlatform {
  rendererHandle: RendererHandle;
  renderer: WebGLRenderer;
  canvas: HTMLCanvasElement;
  scene: Scene;
  camera: PerspectiveCamera;
  director: CameraDirector;
  garage: Garage;
  hero: Hero;
  key: DirectionalLight;
  rim: DirectionalLight;
  hemi: HemisphereLight;
  audio: AudioPort;
  ad: AdPort;
  hud: Hud;
  flow: Flow;
  reduced: MediaQueryList;
  environment: WebGLCubeRenderTarget;
}

export interface GameAppOptions {
  bus?: EventBus;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Runtime composition: stages, input, event routing, single render loop, lifecycle. */
export async function createGameApp(
  platform: GamePlatform,
  options: GameAppOptions = {},
): Promise<App> {
  const {
    rendererHandle,
    renderer,
    canvas,
    scene,
    camera,
    director,
    garage,
    hero,
    audio,
    ad,
    hud,
    reduced,
  } = platform;
  const bus = options.bus ?? gameBus;
  const flow = createFlowController(platform.flow, bus);

  const wash = await createWashStage({
    renderer,
    scene,
    camera,
    body: hero.body,
    car: hero.car,
    canvas,
    hud,
    isWashing: flow.isWashing,
    reducedMotion: () => reduced.matches,
    idle: () => flow.state === "idle",
    strokeActive: () => input.stroke.active != null,
    strokeScreen: () => input.stroke.lastScreen ?? null,
    bus,
  });

  const finale = createFinaleStage({
    scene,
    camera,
    car: hero.car,
    roll: hero.roll,
    garage,
    key: platform.key,
    rim: platform.rim,
    hemi: platform.hemi,
    audio,
    host: hud.root,
    onEnd: () => void flow.dispatch("launchDone"),
    bus,
  });

  const tune = createTuneStage(hud.root, {
    install: (stage, variant) => hero.install(stage, variant),
    bus,
  });

  const viewport = createViewport({
    renderer: rendererHandle,
    director,
    phase: () => flow.state,
    invalidate: () => wash.invalidateRead(),
  });

  let firstTap: [number, number] | null = null;
  let restored = false;

  const activate = () => {
    if (flow.state !== "idle") {
      return;
    }
    flow.beginIntro(performance.now());
    director.play("intro", { reducedMotion: reduced.matches });
    flow.dispatch("start");
    wash.beginIntro();
    hud.setTrackerVisible(true);
    if (!reduced.matches) {
      hud.tracker.animate(
        [
          { opacity: 0, scale: 0.84 },
          { opacity: 1, scale: 1.035, offset: 0.7 },
          { opacity: 1, scale: 1 },
        ],
        { duration: 385, easing: "ease-out" },
      );
    }
  };

  const input = createInputRouter({
    canvas,
    flow,
    audio,
    wash,
    activate,
    bus,
    firstTap(screen) {
      firstTap = screen;
    },
  });

  const unwire = wireGameEvents({
    bus,
    flow,
    audio,
    hud,
    wash,
    director,
    finale,
    ad,
    reducedMotion: () => reduced.matches,
    onTuneMount: (stage) => hero.onMount(stage),
    endStroke: () => input.stroke.endStroke(),
  });

  let readyResolve: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
  let firstFrame = true;
  let frameDebt = 0;

  function frame(dt: number, time: number): void {
    frameDebt += dt;
    if (viewport.lowest && frameDebt < 1 / 30) {
      return;
    }
    const step = frameDebt;
    frameDebt = 0;
    viewport.applyPending();
    director.update(step, time);
    const tick = flow.update(time, reduced.matches);
    if (tick.introDone) {
      const held = input.stroke.active != null;
      const first = held ? input.stroke.lastScreen : firstTap;
      firstTap = null;
      wash.introDone(first, held);
    }
    if (tick.turnDone) {
      wash.turnEnded(time);
    }
    if (tick.shineProgress !== null && (tick.shineProgress < 1 || !restored)) {
      hero.restore(smooth(tick.shineProgress));
      restored = tick.shineProgress === 1;
    }
    if (tick.shineDone) {
      hud.setTrackerVisible(false);
      tune.enter();
    }

    tune.update(step, time);
    wash.update(step, time);
    // live `isWashing()` + active after readback (readback can end washing mid-frame)
    audio.hose(flow.isWashing() && input.stroke.active != null);
    finale.update(step, time);

    // Sample before rendering: a quality resize clears the canvas, so it must be followed by a draw
    // in the same frame (otherwise a black frame flashes).
    viewport.sample(step);
    renderer.info.reset();
    renderer.render(scene, camera);
    wash.render(renderer); // wash-fx overlay after main render

    if (firstFrame) {
      firstFrame = false;
      readyResolve?.();
      readyResolve = undefined;
    }
  }

  const loop = createLoop({
    renderer,
    onFrame: frame,
    onPause: () => audio.suspend(),
    onResume: () => audio.resume(),
  });
  const lifecycle = createLifecycle(ad, {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
  });

  installDebug({
    flow,
    wash,
    tune,
    finale,
    audio,
    hud,
    ad,
    renderer: rendererHandle,
    environment: platform.environment,
  });

  try {
    await Promise.all([renderer.compileAsync(scene, camera), wash.warmup(renderer)]);
  } catch (error) {
    console.warn("renderer.compileAsync failed; continuing without shader precompile.", error);
  }

  let disposed = false;
  return {
    ready,
    start() {
      director.startIdle(performance.now());
      loop.start();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      lifecycle.dispose();
      loop.dispose();
      director.dispose();
      ad.dispose();
      unwire();
      input.dispose();
      viewport.dispose();
      finale.dispose();
      wash.dispose();
      hud.dispose();
      tune.dispose();
      audio.dispose();
      flow.dispose();
      rendererHandle.dispose();
      canvas.remove();
      scene.clear();
      bus.clear();
    },
  };
}
