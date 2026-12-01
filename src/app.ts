import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene } from "three";
import { CAMERA } from "./config";
import { createCameraRig } from "./core/camera-rig";
import { createLoop } from "./core/loop";
import { createRenderer } from "./core/renderer";

export interface App {
  start(): void;
  stop(): void;
  dispose(): void;
}

export function createApp(): App {
  const rendererHandle = createRenderer();
  const renderer = rendererHandle.renderer;
  document.body.prepend(renderer.domElement);

  const scene = new Scene();
  scene.background = new Color("#263747");

  const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  const rig = createCameraRig(camera);

  const hemi = new HemisphereLight("#daefff", "#283442", 1.35);
  const key = new DirectionalLight("#ffdaab", 3);
  key.position.set(-3, 7, -6);
  const rim = new DirectionalLight("#5edcff", 2.6);
  rim.position.set(4, 2, 4);
  scene.add(hemi, key, rim);

  const resize = () => {
    rendererHandle.resize();
    rig.setViewport(
      document.documentElement.clientWidth || globalThis.innerWidth,
      document.documentElement.clientHeight || globalThis.innerHeight,
    );
  };
  resize();
  globalThis.addEventListener("resize", resize, false);

  const loop = createLoop({
    onFrame(dt) {
      rig.update(dt);
      renderer.render(scene, camera);
    },
  });

  let disposed = false;

  return {
    start() {
      loop.start();
    },
    stop() {
      loop.stop();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      loop.dispose();
      globalThis.removeEventListener("resize", resize, false);
      rendererHandle.dispose();
      renderer.domElement.remove();
      scene.clear();
    },
  };
}
