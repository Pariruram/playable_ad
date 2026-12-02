import { QUALITY } from "../config";
import type { CameraDirector } from "../camera/director";
import type { Phase } from "../core/fsm";
import { isTouchDevice } from "../core/device";
import { createQualityController } from "../core/quality";
import type { RendererHandle } from "../core/renderer";

export interface Viewport {
  /** Request a resize; applied at the next frame boundary before drawing. */
  resize(): void;
  /** Apply a pending resize before the frame draw (prevents a cleared black frame). */
  applyPending(): void;
  /** Feed a frame duration; may step the adaptive level and resize. */
  sample(dt: number): void;
  readonly pixelRatio: number;
  /** True on the weakest tier: callers cap the frame rate to 30 fps. */
  readonly lowest: boolean;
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
  const profile = isTouchDevice() ? QUALITY.touch : QUALITY.desktop;
  let pixelLevel = 0;
  const quality = createQualityController(profile.pixelRatios.length, {
    warmupMs: QUALITY.warmupMs,
    windowMs: QUALITY.windowMs,
    poorFrameMs: QUALITY.poorFrameMs,
    stepUpWindows: QUALITY.stepUpWindows,
  });
  const cap = () => Math.min(globalThis.devicePixelRatio || 1, profile.maxDpr);
  const currentPixelRatio = () => Math.min(profile.pixelRatios[pixelLevel], cap());

  function applyResize(): void {
    renderer.setPixelRatio(currentPixelRatio());
    renderer.resize();
    const [width, height] = viewportSize();
    director.setViewport(width, height);
    if (phase() === "front" || phase() === "back") {
      invalidate();
    }
  }

  let pendingResize = false;
  const onResize = () => {
    pendingResize = true;
  };
  globalThis.addEventListener("resize", onResize);
  applyResize();

  return {
    resize() {
      pendingResize = true;
    },
    applyPending() {
      if (!pendingResize) {
        return;
      }
      pendingResize = false;
      applyResize();
    },
    sample(dt) {
      const nextLevel = quality.sample(dt * 1000);
      if (nextLevel !== pixelLevel) {
        const before = currentPixelRatio();
        pixelLevel = nextLevel;
        // Only resize when the effective ratio changes; otherwise keep the current canvas contents.
        if (currentPixelRatio() !== before) {
          applyResize();
        }
      }
    },
    get pixelRatio() {
      return renderer.getPixelRatio();
    },
    get lowest() {
      return pixelLevel === profile.pixelRatios.length - 1;
    },
    dispose() {
      globalThis.removeEventListener("resize", onResize);
    },
  };
}
