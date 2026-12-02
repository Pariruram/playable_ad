import { ACESFilmicToneMapping, SRGBColorSpace, WebGLRenderer } from "three";
import { QUALITY } from "../config";
import { isTouchDevice } from "./device";

const profile = () => (isTouchDevice() ? QUALITY.touch : QUALITY.desktop);

export interface RendererHandle {
  readonly renderer: WebGLRenderer;
  resize(): void;
  /** Set renderer pixel ratio; clamped to `min(devicePixelRatio, profile.maxDpr)`. Re-applies size. */
  setPixelRatio(ratio: number): void;
  /** Current effective renderer pixel ratio. */
  getPixelRatio(): number;
  onContextLost(listener: () => void): () => void;
  dispose(): void;
}

/** Hard cap: never render above the device ratio or the active profile cap. */
function pixelRatioCap(): number {
  return Math.min(globalThis.devicePixelRatio || 1, profile().maxDpr);
}

export function createRenderer(): RendererHandle {
  const renderer = new WebGLRenderer({
    // MSAA is fixed at context creation. Touch devices are the ones that can reach the 0.7
    // quality tier, so the weak mobile path starts without antialiasing; desktop keeps it.
    antialias: !isTouchDevice(),
    powerPreference: "high-performance",
    alpha: false,
    stencil: false,
    depth: true,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setPixelRatio(pixelRatioCap());
  // Frame stats are reset manually per frame so `renderer.info` reports totals for the whole frame.
  renderer.info.autoReset = false;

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
    setPixelRatio(ratio: number) {
      // Clamp to [0.01, cap]; three re-applies size on pixel-ratio change.
      const clamped = Math.min(Math.max(Number.isFinite(ratio) ? ratio : pixelRatioCap(), 0.01), pixelRatioCap());
      renderer.setPixelRatio(clamped);
    },
    getPixelRatio() {
      return renderer.getPixelRatio();
    },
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
