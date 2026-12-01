import { ACESFilmicToneMapping, SRGBColorSpace, WebGLRenderer } from "three";
import { QUALITY } from "../config";

export interface RendererHandle {
  readonly renderer: WebGLRenderer;
  resize(): void;
  onContextLost(listener: () => void): () => void;
  dispose(): void;
}

export function createRenderer(): RendererHandle {
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
    stencil: false,
    depth: true,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, QUALITY.maxDpr));

  const canvas = renderer.domElement;
  const lostListeners = new Set<() => void>();

  const onLost = (event: Event) => {
    event.preventDefault();
    for (const listener of lostListeners) {
      listener();
    }
  };

  canvas.addEventListener("webglcontextlost", onLost, false);

  function resize(): void {
    const width = document.documentElement.clientWidth || globalThis.innerWidth;
    const height = document.documentElement.clientHeight || globalThis.innerHeight;
    renderer.setSize(width, Math.max(height, 1), false);
  }

  return {
    renderer,
    resize,
    onContextLost(listener) {
      lostListeners.add(listener);
      return () => lostListeners.delete(listener);
    },
    dispose() {
      lostListeners.clear();
      canvas.removeEventListener("webglcontextlost", onLost, false);
      renderer.dispose();
    },
  };
}
