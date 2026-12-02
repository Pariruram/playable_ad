import { Color, DirectionalLight, HemisphereLight, MathUtils, PMREMGenerator, Scene } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { AD, QUALITY, TIMING } from "./config";
import { createAdBridge } from "./ad/bridge";
import { createLifecycle } from "./ad/lifecycle";
import { createAudio } from "./audio/audio";
import { gameBus } from "./app/events";
import { CameraDirector } from "./camera/director";
import type { CameraPose } from "./camera/poses";
import { createFlow } from "./core/fsm";
import { createLoop } from "./core/loop";
import { createQualityController } from "./core/quality";
import { createRenderer } from "./core/renderer";
import { createHero } from "./entities/car";
import { makeGarage } from "./entities/garage";
import { createStrokeInput } from "./input/stroke-input";
import type { ScreenPoint, StrokeInput } from "./input/stroke-input";
import { createFinaleStage } from "./stages/finale/finale-stage";
import { createTuneStage } from "./stages/tune/tune-stage";
import { createWashStage } from "./stages/wash/wash-stage";
import type { WashStage } from "./stages/wash/wash-stage";
import { createHud } from "./ui/hud";

export interface App {
  readonly ready: Promise<void>;
  start(): void;
  dispose(): void;
}

export async function createApp(): Promise<App> {
  const rendererHandle = createRenderer();
  const renderer = rendererHandle.renderer;
  document.body.prepend(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new Scene();
  scene.background = new Color("#263747");

  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.78;

  const hemi = new HemisphereLight("#daefff", "#283442", 1.35);
  const key = new DirectionalLight("#ffdaab", 3);
  key.position.set(-3, 7, -6);
  const rim = new DirectionalLight("#5edcff", 2.6);
  rim.position.set(4, 2, 4);
  scene.add(hemi, key, rim);

  const director = new CameraDirector();
  const camera = director.camera;

  const garage = makeGarage(scene);
  const hero = await createHero(scene);
  const audio = createAudio();
  // Adapter selected at compile time via `__AD_NETWORK__`; CTA URL stays a runtime input.
  const ad = createAdBridge(AD.ctaUrl);

  const uiRoot = document.getElementById("ui");
  if (!uiRoot) {
    throw new Error("Missing #ui");
  }
  const hud = createHud(uiRoot);
  const flow = createFlow();

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let introAt: number | null = null;
  let firstTap: ScreenPoint | null = null;
  let turnAt = 0;
  let cleanAt = 0;
  let restored = false;
  // Adaptive pixel ratio: discrete level into QUALITY.pixelRatios (0 = highest quality).
  let pixelLevel = 0;
  const quality = createQualityController(QUALITY.pixelRatios.length);
  let strokeInput: StrokeInput | null = null;
  let readyResolve: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
  let firstFrame = true;

  function canWash(): boolean {
    return flow.isWashing();
  }

  function activate(): void {
    if (flow.state !== "idle") {
      return;
    }
    introAt = performance.now();
    director.play("intro", { reducedMotion: reduced.matches });
    flow.dispatch("start");
    washStage.beginIntro();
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
  }

  const washStage: WashStage = await createWashStage({
    renderer,
    scene,
    camera,
    body: hero.body,
    car: hero.car,
    canvas,
    hud,
    isWashing: canWash,
    reducedMotion: () => reduced.matches,
    idle: () => flow.state === "idle",
    strokeActive: () => strokeInput?.active != null,
    strokeScreen: () => strokeInput?.lastScreen ?? null,
  });

  // Discrete wash events from WashStage: routing to flow + HUD + audio cue (no per-frame events).
  const offWashHalf = gameBus.on("wash:half", () => {
    strokeInput?.endStroke();
    audio.hose(false);
    flow.dispatch("half");
    hud.setTurnVisible(true);
    gameBus.emit("audio:cue", { id: "ui_confirm", volume: 0.48 });
  });
  const offWashDone = gameBus.on("wash:done", () => {
    strokeInput?.endStroke();
    audio.hose(false);
    flow.dispatch("washDone");
    cleanAt = performance.now();
    gameBus.emit("audio:cue", { id: "sparkle", volume: 0.66 });
  });
  // `audio:cue` -> `audio.snd`; stages never call audio directly.
  const offAudioCue = gameBus.on("audio:cue", (cue) => {
    audio.snd(cue.id, cue.volume, cue.rate);
  });

  const strokeInputInstance = createStrokeInput({
    canvas,
    // StrokeInput already rejects non-left buttons; app gates on flow.
    canStart: () => canWash() || flow.state === "idle" || flow.state === "intro",
    onStart() {
      activate();
      firstTap = null;
      washStage.strokeStart();
    },
    onMove(points) {
      washStage.strokeMove(points);
    },
    onEnd(end) {
      if (end.type === "up") {
        if (flow.state === "intro" && end.screen) {
          firstTap = end.screen;
        }
      } else if (end.type === "cancel") {
        firstTap = null;
      }
      washStage.strokeEnd();
      audio.hose(false);
    },
  });
  strokeInput = strokeInputInstance;

  const onKeyDown = (event: KeyboardEvent) => {
    if (
      flow.state === "idle" &&
      !event.repeat &&
      (event.code === "Space" || event.code === "Enter")
    ) {
      event.preventDefault();
      activate();
    }
  };
  const unlock = () => audio.unlock();

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
  window.addEventListener("keydown", unlock);

  const offTurn = hud.onTurn(() => {
    if (flow.state !== "turn") {
      return;
    }
    hud.setTurnVisible(false);
    flow.dispatch("turn");
    turnAt = performance.now();
    washStage.turnStarted(turnAt);
    director.play("turn", { reducedMotion: reduced.matches });
    audio.snd("whoosh", 0.52, 0.88);
  });
  const offMute = hud.onMute((muted) => audio.setMuted(muted));

  const finale = createFinaleStage({
    scene,
    camera,
    car: hero.car,
    roll: hero.roll,
    garage,
    key,
    rim,
    hemi,
    audio,
    host: hud.root,
    onEnd() {
      flow.dispatch("launchDone");
    },
  });

  // Finale CTA once: end-card emits `finale:cta`; app routes to ad bridge (CTA-once there).
  const offFinaleCta = gameBus.on("finale:cta", () => ad.openStore());

  const tune = createTuneStage(hud.root, {
    install: (stage, variant) => hero.install(stage, variant),
  });

  // Tune discrete events: camera, hero mount, flow + finale handoff; audio via `audio:cue`.
  const offTuneStage = gameBus.on("tune:stage", ({ stage }) => {
    director.play(`tune${stage}` as CameraPose, { reducedMotion: reduced.matches });
  });
  const offTuneMount = gameBus.on("tune:mount", ({ stage }) => {
    hero.onMount(stage);
    audio.hose(false);
  });
  const offTuneDone = gameBus.on("tune:done", () => {
    flow.dispatch("tuneDone");
    director.stop();
    finale.start(performance.now(), director.look);
  });

  function viewport(): [number, number] {
    return [
      document.documentElement.clientWidth || globalThis.innerWidth,
      document.documentElement.clientHeight || globalThis.innerHeight,
    ];
  }

  /** Hard cap: never render above the device ratio or `QUALITY.maxDpr`. */
  function pixelCap(): number {
    return Math.min(globalThis.devicePixelRatio || 1, QUALITY.maxDpr);
  }

  /** Effective pixel ratio for the current adaptive level. */
  function currentPixelRatio(): number {
    return Math.min(QUALITY.pixelRatios[pixelLevel], pixelCap());
  }

  const resize = () => {
    // Re-apply renderer pixel ratio + size and camera viewport on any change.
    rendererHandle.setPixelRatio(currentPixelRatio());
    rendererHandle.resize();
    const [width, height] = viewport();
    director.setViewport(width, height);
    if (flow.state === "front" || flow.state === "back") {
      washStage.invalidateRead();
    }
  };
  resize();
  globalThis.addEventListener("resize", resize);

  function frame(dt: number, time: number): void {
    const state = flow.state;
    director.update(dt, time);
    if (state === "intro" && introAt !== null) {
      const progress = MathUtils.clamp(
        (time - introAt) / (reduced.matches ? 1 : TIMING.intro),
        0,
        1,
      );
      if (progress === 1) {
        flow.dispatch("introDone");
        const input = strokeInput;
        const held = input?.active != null;
        const first: ScreenPoint | null = held ? (input?.lastScreen ?? null) : firstTap;
        firstTap = null;
        washStage.introDone(first, held);
        introAt = null;
      }
    }
    if (state === "turning") {
      const progress = MathUtils.clamp(
        (time - turnAt) / (reduced.matches ? 460 : TIMING.turn),
        0,
        1,
      );
      if (progress === 1) {
        // app keeps `turnAt` + flow; stage owns turn scoring.
        flow.dispatch("turnDone");
        washStage.turnEnded(time);
      }
    }
    if (state === "done") {
      const progress = MathUtils.clamp((time - cleanAt) / TIMING.shine, 0, 1);
      if (progress < 1 || !restored) {
        hero.restore(progress * progress * (3 - 2 * progress));
        restored = progress === 1;
      }
      if (time - cleanAt > 1830) {
        hud.setTrackerVisible(false);
        flow.dispatch("shineDone");
        tune.enter();
      }
    }

    tune.update(dt, time);

    const washing = canWash();
    washStage.update(dt, time, washing);

    // live `canWash()` + active after readback (readback can end washing mid-frame)
    audio.hose(canWash() && strokeInput?.active != null);
    finale.update(time);

    // Whole-frame stats: reset once, then main scene + washer overlay accumulate.
    renderer.info.reset();
    renderer.render(scene, camera);
    washStage.render(renderer); // wash-fx overlay after main render

    // Adaptive pixel ratio from measured frame time `dt` (seconds -> ms).
    const nextLevel = quality.sample(dt * 1000);
    if (nextLevel !== pixelLevel) {
      pixelLevel = nextLevel;
      resize(); // re-apply renderer size + camera viewport; no extra render pass
    }

    if (firstFrame) {
      firstFrame = false;
      readyResolve?.();
      readyResolve = undefined;
    }
  }

  const loop = createLoop({
    renderer,
    onFrame: (dt, now) => frame(dt, now),
    onPause: () => audio.suspend(),
    onResume: () => audio.resume(),
  });
  const lifecycle = createLifecycle(ad, {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
  });

  if (import.meta.env.DEV) {
    (globalThis as typeof globalThis & { __ad?: unknown }).__ad = {
      state: () => ({
        phase: flow.state,
        progress: washStage.display,
        score: washStage.lastScore,
        tuneStage: tune.stage,
        finale: finale.state(),
        audio: audio.ready(),
        network: ad.id,
        viewable: ad.isViewable(),
        trackerVisible: !hud.tracker.hidden,
        turnVisible: !hud.turn.hidden,
        // Perf evidence (renderer.info); pixelRatio reflects adaptive DPR.
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        pixelRatio: rendererHandle.getPixelRatio(),
      }),
      score: () => washStage.readScore(),
      cta: () => ad.openStore(),
      paintView: (stride = 34) => washStage.paintView(stride),
    };
  }

  // Precompile shaders for everything constructed above before the first frame.
  // Never block boot on this: a compile failure just skips precompilation.
  try {
    await renderer.compileAsync(scene, camera);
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
      offWashHalf();
      offWashDone();
      offAudioCue();
      offTurn();
      offMute();
      offTuneStage();
      offTuneMount();
      offTuneDone();
      offFinaleCta();
      finale.dispose(); // restore scene + remove owned resources before scene.clear()
      strokeInputInstance.dispose(); // app disposes input
      washStage.dispose(); // stage disposes dirt/fx/meter/textures
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock);
      globalThis.removeEventListener("resize", resize);
      hud.dispose();
      tune.dispose();
      audio.dispose();
      rendererHandle.dispose();
      renderer.domElement.remove();
      scene.clear();
      gameBus.clear();
    },
  };
}
