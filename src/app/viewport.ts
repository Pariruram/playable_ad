import { QUALITY } from "../config";
import type { CameraDirector } from "../camera/director";
import type { Phase } from "../core/fsm";
import { createQualityController } from "../core/quality";
import type { RendererHandle } from "../core/renderer";

export interface Viewport {
  /** Re-apply pixel ratio, canvas size and camera aspect (also calls the wash invalidate hook). */
  resize(): void;
  /** Feed a frame duration; may step the adaptive level and resize. */
  sample(dt: number): void;
  readonly pixelRatio: number;
  dispose(): void;
}

export interface ViewportOptions {
  renderer: RendererHandle;
  director: CameraDirector;
  phase(): Phase;
  /** Called when front/back geometry needs a fresh readback after a resize. */
  invalidate(): void;
}

function viewportSize(): [number, number] {
  return [
    document.documentElement.clientWidth || globalThis.innerWidth,
    document.documentElement.clientHeight || globalThis.innerHeight,
  ];
}

/** Renderer sizing + adaptive pixel ratio. Owns the `resize` listener. */
export function createViewport({
  renderer,
  director,
  phase,
  invalidate,
}: ViewportOptions): Viewport {
  let pixelLevel = 0;
  const quality = createQualityController(QUALITY.pixelRatios.length);
  const cap = () => Math.min(globalThis.devicePixelRatio || 1, QUALITY.maxDpr);
  const currentPixelRatio = () => Math.min(QUALITY.pixelRatios[pixelLevel], cap());

  function resize(): void {
    renderer.setPixelRatio(currentPixelRatio());
    renderer.resize();
    const [width, height] = viewportSize();
    director.setViewport(width, height);
    if (phase() === "front" || phase() === "back") {
      invalidate();
    }
  }

  const onResize = () => resize();
  globalThis.addEventListener("resize", onResize);
  resize();

  return {
    resize,
    sample(dt) {
      const nextLevel = quality.sample(dt * 1000);
      if (nextLevel !== pixelLevel) {
        pixelLevel = nextLevel;
        resize();
      }
    },
    get pixelRatio() {
      return renderer.getPixelRatio();
    },
    dispose() {
      globalThis.removeEventListener("resize", onResize);
    },
  };
}
