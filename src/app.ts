import {
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { AD, CAMERA, QUALITY, TIMING } from "./config";
import { createAdBridge } from "./ad/bridge";
import { createLifecycle } from "./ad/lifecycle";
import { createAudio } from "./audio/audio";
import { createCameraRig } from "./core/camera-rig";
import { createFlow } from "./core/fsm";
import { createLoop } from "./core/loop";
import { ENOUGH, mapWashProgress } from "./core/progress";
import { createQualityController } from "./core/quality";
import { createRenderer } from "./core/renderer";
import { createHero } from "./entities/car";
import { makeGarage } from "./entities/garage";
import { createFinale } from "./stages/finale/finale";
import { createTunePanel } from "./stages/tune/tune-panel";
import { createWashFx } from "./stages/wash/wash-fx";
import { loadAtlasCoverage } from "./stages/wash/atlas";
import { createSurfaceDirt, makeDirtTextures } from "./stages/wash/surface-dirt";
import { createViewWash } from "./stages/wash/view-wash";
import { createHud } from "./ui/hud";
import { createWashMeter } from "./ui/wash-meter";

export interface App {
  readonly ready: Promise<void>;
  start(): void;
  dispose(): void;
}

const RADIUS = 0.57;
const HARDNESS = 0.69;
const smooth = (value: number) => {
  const t = MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

interface Intro {
  angle: number;
  zoom: number;
  at: number;
}

interface TunePose {
  start: number;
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

  const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  const rig = createCameraRig(camera);
  const look = new Vector3(...CAMERA.target);
  const startArm = new Vector3(...CAMERA.startArm).normalize();
  const azimuth = Math.atan2(startArm.x, -startArm.z);

  const garage = makeGarage(scene);
  const hero = await createHero(scene);
  const atlasCoverage = await loadAtlasCoverage();
  const dirtTextures = makeDirtTextures();
  const dirt = createSurfaceDirt({
    renderer,
    mesh: hero.body,
    uvChannel: "uv1",
    coverage: atlasCoverage,
    atlasPad: 1.4,
    allowSubtexel: true,
    ...dirtTextures,
  });
  const wash = createViewWash(renderer, hero.body, hero.car, dirt);
  const audio = createAudio();
  // Adapter selected at compile time via `__AD_NETWORK__`; CTA URL stays a runtime input.
  const ad = createAdBridge(AD.ctaUrl);

  const uiRoot = document.getElementById("ui");
  if (!uiRoot) {
    throw new Error("Missing #ui");
  }
  const hud = createHud(uiRoot);
  const fx = createWashFx(scene, camera, hud);
  const meter = createWashMeter(hud.tracker);
  const flow = createFlow();

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let idleStart = performance.now();
  let intro: Intro | null = null;
  let firstTap: [number, number] | null = null;
  let turnAt = 0;
  let cleanAt = 0;
  let baseline = 0;
  let display = 0;
  let lastRead = 0;
  let needsRead = false;
  let edited = false;
  let lastScore = 0;
  let side = 0;
  let restored = false;
  // Adaptive pixel ratio: discrete level into QUALITY.pixelRatios (0 = highest quality).
  let pixelLevel = 0;
  const quality = createQualityController(QUALITY.pixelRatios.length);
  let tunePose: TunePose | null = null;
  let active: number | null = null;
  let prevScreen: [number, number] | null = null;
  let prevHit: Vector3 | null = null;
  let impact: Vector3 | null = null;
  let queue: Vector3[] = [];

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let readyResolve: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
  let firstFrame = true;

  function setProgress(value: number): void {
    display = value;
    meter.set(value, !reduced.matches);
  }

  function canWash(): boolean {
    return flow.isWashing();
  }

  function activate(): void {
    if (flow.state !== "idle") {
      return;
    }
    const fromAngle = rig.state.angle;
    const fromZoom = rig.state.zoom;
    intro = { angle: fromAngle, zoom: fromZoom, at: performance.now() };
    rig.animate(
      TIMING.intro,
      (progress) => {
        const eased = smooth(progress);
        return {
          angle: fromAngle * (1 - eased),
          zoom: MathUtils.lerp(fromZoom, 1, eased),
          look,
        };
      },
      { reducedMotion: reduced.matches },
    );
    flow.dispatch("start");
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

  function rayHit(x: number, y: number): Vector3 | null {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(
      ((x - bounds.left) / bounds.width) * 2 - 1,
      1 - ((y - bounds.top) / bounds.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(hero.body, false)[0]?.point ?? null;
  }

  function stage(x: number, y: number): void {
    const hit = rayHit(x, y);
    if (!hit) {
      prevHit = impact = null;
      return;
    }
    impact = hit;
    const local = hero.body.worldToLocal(hit.clone());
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

  function push(event: PointerEvent): void {
    const x = event.clientX;
    const y = event.clientY;
    if (flow.state === "intro") {
      prevScreen = [x, y];
      return;
    }
    if (prevScreen) {
      const dx = x - prevScreen[0];
      const dy = y - prevScreen[1];
      const count = Math.min(64, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 7)));
      for (let index = 1; index <= count; index++) {
        stage(prevScreen[0] + (dx * index) / count, prevScreen[1] + (dy * index) / count);
      }
    } else {
      stage(x, y);
    }
    prevScreen = [x, y];
  }

  function finishStroke(): void {
    active = prevScreen = prevHit = impact = null;
    needsRead = true;
    audio.hose(false);
  }

  function readScore(): number {
    if (!canWash()) {
      return lastScore;
    }
    lastScore = wash.measure(camera);
    const mapped = mapWashProgress(lastScore, baseline, display, side);
    if (mapped.complete) {
      finishStroke();
      queue = [];
      wash.sweep(camera);
      if (side === 0) {
        flow.dispatch("half");
        setProgress(mapped.progress);
        hud.setTurnVisible(true);
        audio.snd("ui_confirm", 0.48);
      } else {
        flow.dispatch("washDone");
        cleanAt = performance.now();
        dirt.finish();
        setProgress(mapped.progress);
        fx.celebration();
        audio.snd("sparkle", 0.66);
      }
    } else {
      setProgress(mapped.progress);
    }
    return lastScore;
  }

  const onPointerDown = (event: PointerEvent) => {
    if (
      (!canWash() && flow.state !== "idle" && flow.state !== "intro") ||
      active !== null ||
      event.button !== 0
    ) {
      return;
    }
    activate();
    firstTap = null;
    active = event.pointerId;
    prevScreen = prevHit = impact = null;
    try {
      canvas.setPointerCapture(active);
    } catch {
      // Synthetic pointers (QA) are not captured by the browser.
    }
    push(event);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== active) {
      return;
    }
    if (event.pointerType === "mouse" && !(event.buttons & 1)) {
      finishStroke();
      return;
    }
    const samples = event.getCoalescedEvents?.() ?? [];
    if (samples.length) {
      for (const sample of samples) {
        push(sample);
      }
    }
    if (!prevScreen || prevScreen[0] !== event.clientX || prevScreen[1] !== event.clientY) {
      push(event);
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== active) {
      return;
    }
    if (event.type === "pointerup") {
      if (flow.state === "intro") {
        firstTap = [event.clientX, event.clientY];
      } else if (
        prevScreen &&
        (prevScreen[0] !== event.clientX || prevScreen[1] !== event.clientY)
      ) {
        push(event);
      }
    } else {
      firstTap = null;
    }
    finishStroke();
  };
  const onBlur = () => {
    if (active !== null) {
      finishStroke();
    }
  };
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

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", onBlur);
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
    rig.animate(
      TIMING.turn,
      (progress) => {
        const eased = smooth(progress);
        const pull =
          progress < 0.78 ? 0.255 * Math.pow(Math.sin((Math.PI * progress) / 0.78), 1.24) : 0;
        const bumpProgress = MathUtils.clamp((progress - 0.75) / 0.25, 0, 1);
        const bump =
          reduced.matches || progress === 1
            ? 0
            : -0.088 *
              Math.sin(bumpProgress * Math.PI * 2.15) *
              (1 - bumpProgress) *
              (1 - bumpProgress * 0.27);
        return {
          angle: Math.PI * eased,
          zoom: reduced.matches || progress === 1 ? 1 : 1 + pull + bump,
          look,
        };
      },
      { reducedMotion: reduced.matches },
    );
    audio.snd("whoosh", 0.52, 0.88);
  });
  const offMute = hud.onMute((muted) => audio.setMuted(muted));

  const finale = createFinale({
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
    onCta() {
      ad.openStore();
    },
  });

  const tune = createTunePanel(hud.root, {
    install: (stage, variant) => hero.install(stage, variant),
    onStage(stage) {
      const pose = [
        { angle: azimuth - 0.23, zoom: 0.84, y: 0.64, forward: -0.48 },
        { angle: azimuth + Math.PI / 2, zoom: 1.015, y: 0.8, forward: 0 },
        { angle: Math.PI, zoom: 1, y: 0.86, forward: 0 },
      ][stage];
      const fromAngle = rig.state.angle;
      const fromZoom = rig.state.zoom;
      const fromLook = rig.state.look.clone();
      const delta =
        MathUtils.euclideanModulo(pose.angle - fromAngle + Math.PI, Math.PI * 2) - Math.PI;
      tunePose = { start: performance.now() };
      look.set(0, pose.y, pose.forward);
      rig.animate(
        TIMING.tuneStage,
        (progress) => {
          const eased = smooth(progress);
          return {
            angle: progress === 1 ? pose.angle : fromAngle + delta * eased,
            zoom: MathUtils.lerp(fromZoom, pose.zoom, eased),
            look: new Vector3(
              0,
              MathUtils.lerp(fromLook.y, pose.y, eased),
              MathUtils.lerp(fromLook.z, pose.forward, eased),
            ),
          };
        },
        { reducedMotion: reduced.matches },
      );
    },
    onMount(stage) {
      hero.onMount(stage);
      audio.hose(false);
      audio.snd("drop_place", 0.62, 0.95 + stage * 0.038);
    },
    onChoose() {
      audio.snd("ui_click", 0.44);
    },
    onFinished() {
      flow.dispatch("tuneDone");
      rig.stop();
      finale.start(performance.now(), look);
    },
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
    rig.setViewport(width, height);
    if (flow.state === "front" || flow.state === "back") {
      needsRead = true;
    }
  };
  resize();
  globalThis.addEventListener("resize", resize);

  function frame(dt: number, time: number): void {
    meter.update(time);
    const state = flow.state;
    rig.update(dt, time);
    if (state === "intro" && intro) {
      const progress = MathUtils.clamp(
        (time - intro.at) / (reduced.matches ? 1 : TIMING.intro),
        0,
        1,
      );
      if (progress === 1) {
        flow.dispatch("introDone");
        const first = active !== null ? prevScreen : firstTap;
        firstTap = null;
        prevHit = null;
        if (first) {
          stage(first[0], first[1]);
          if (active === null) {
            impact = null;
          }
        }
        needsRead = true;
        intro = null;
      }
    }
    if (state === "turning") {
      const progress = MathUtils.clamp(
        (time - turnAt) / (reduced.matches ? 460 : TIMING.turn),
        0,
        1,
      );
      if (progress === 1) {
        side = 1;
        flow.dispatch("turnDone");
        baseline = wash.measure(camera);
        lastScore = baseline;
        lastRead = time;
        setProgress(50);
        if (baseline >= ENOUGH) {
          readScore();
        }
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
        tune.start();
      }
    }
    if (state === "tune" && tunePose) {
      const progress = MathUtils.clamp(
        (time - tunePose.start) / (reduced.matches ? 180 : TIMING.tuneStage),
        0,
        1,
      );
      if (progress === 1) {
        tunePose = null;
      }
    }

    tune.update(time);

    if (canWash() && queue.length) {
      dirt.dab(queue, RADIUS, HARDNESS);
      queue = [];
      edited = true;
    }
    if (canWash() && (needsRead || (edited && time - lastRead > 330))) {
      needsRead = false;
      edited = false;
      lastRead = time;
      readScore();
    }

    audio.hose(canWash() && active !== null);
    const washerVisible = canWash() || state === "idle" || state === "intro";
    fx.frame(
      time,
      washerVisible,
      impact,
      canWash() && active !== null,
      prevScreen,
      washerVisible && active === null,
    );
    finale.update(time);

    // Whole-frame stats: reset once, then main scene + washer overlay accumulate.
    renderer.info.reset();
    renderer.render(scene, camera);
    fx.render(renderer);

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
        progress: display,
        score: lastScore,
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
      score: () => readScore(),
      cta: () => ad.openStore(),
      paintView: (stride = 34) => {
        const points: Vector3[] = [];
        for (let y = 0; y < innerHeight; y += stride) {
          for (let x = 0; x < innerWidth; x += stride) {
            const hit = rayHit(x, y);
            if (hit) {
              points.push(hero.body.worldToLocal(hit.clone()));
            }
          }
        }
        dirt.dab(points, RADIUS, HARDNESS);
        return readScore();
      },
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
      idleStart = performance.now();
      if (!reduced.matches) {
        rig.startIdle(idleStart);
      } else {
        rig.applyView({ angle: 0, zoom: 1, look });
      }
      loop.start();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      lifecycle.dispose();
      loop.dispose();
      rig.dispose();
      ad.dispose();
      offTurn();
      offMute();
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock);
      globalThis.removeEventListener("resize", resize);
      hud.dispose();
      tune.dispose();
      audio.dispose();
      dirt.dispose();
      dirtTextures.dispose();
      rendererHandle.dispose();
      renderer.domElement.remove();
      scene.clear();
    },
  };
}
