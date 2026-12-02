import {
  Color,
  CubeCamera,
  CubeReflectionMapping,
  DirectionalLight,
  HalfFloatType,
  HemisphereLight,
  LinearMipmapLinearFilter,
  Scene,
  WebGLCubeRenderTarget,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { AD } from "../config";
import { createAdBridge } from "../ad/bridge";
import { createAudio } from "../audio/audio";
import { CameraDirector } from "../camera/director";
import { createFlow } from "../core/fsm";
import { createRenderer } from "../core/renderer";
import { createHero } from "../entities/car";
import { makeGarage } from "../entities/garage";
import { createHud } from "../ui/hud";
import { createGameApp } from "./game-app";
import type { App, GamePlatform } from "./game-app";

export type { App } from "./game-app";

/**
 * Composition root: renderer, scene/environment, lights, hero, garage, audio, ad, HUD, FSM.
 * Gameplay/runtime wiring lives in `createGameApp`.
 */
export async function createApp(): Promise<App> {
  const rendererHandle = createRenderer();
  const renderer = rendererHandle.renderer;
  document.body.prepend(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color("#263747");

  // 64 px studio cube used directly as the environment (no 256 px PMREM expansion).
  const cubeTarget = new WebGLCubeRenderTarget(64, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const cubeCamera = new CubeCamera(0.1, 100, cubeTarget);
  const room = new RoomEnvironment();
  cubeCamera.update(renderer, room);
  room.dispose();
  cubeTarget.texture.mapping = CubeReflectionMapping;
  scene.environment = cubeTarget.texture;
  scene.environmentIntensity = 0.78;

  const hemi = new HemisphereLight("#daefff", "#283442", 1.35);
  const key = new DirectionalLight("#ffdaab", 3);
  key.position.set(-3, 7, -6);
  const rim = new DirectionalLight("#5edcff", 2.6);
  rim.position.set(4, 2, 4);
  scene.add(hemi, key);

  const director = new CameraDirector();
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

  const platform: GamePlatform = {
    rendererHandle,
    renderer,
    canvas: renderer.domElement,
    scene,
    camera: director.camera,
    director,
    garage,
    hero,
    key,
    rim,
    hemi,
    audio,
    ad,
    hud,
    flow,
    reduced,
    environment: cubeTarget,
  };

  return createGameApp(platform);
}
