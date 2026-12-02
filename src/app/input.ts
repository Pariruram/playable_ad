import type { AudioPort } from "../audio/audio";
import type { EventBus } from "./events";
import { createStrokeInput } from "../input/stroke-input";
import type { ScreenPoint, StrokeInput } from "../input/stroke-input";
import type { WashStage } from "../stages/wash/wash-stage";
import type { FlowController } from "./flow";

export interface InputRouterOptions {
  canvas: HTMLElement;
  flow: FlowController;
  audio: AudioPort;
  /** Wash stroke sink (intro bypass + local conversion live in the stage). */
  wash: WashStage;
  /** Idle tap / Space / Enter starts the game. */
  activate(): void;
  /** Intro first-tap bookkeeping: screen point, or `null` after cancel. */
  firstTap(screen: ScreenPoint | null): void;
  /** Event bus; defaults to the app-wide `gameBus`. */
  bus?: EventBus;
}

export interface InputRouter {
  readonly stroke: StrokeInput;
  dispose(): void;
}

/** Pointer strokes + idle keyboard start + one-shot audio unlock. Owns their listeners. */
export function createInputRouter({
  canvas,
  flow,
  audio,
  wash,
  activate,
  firstTap,
  bus,
}: InputRouterOptions): InputRouter {
  const stroke = createStrokeInput({
    canvas,
    bus,
    canStart: () => flow.isWashing() || flow.state === "idle" || flow.state === "intro",
    onStart() {
      activate();
      firstTap(null);
      wash.strokeStart();
    },
    onMove(points) {
      wash.strokeMove(points);
    },
    onEnd(end) {
      if (end.type === "up") {
        if (flow.state === "intro" && end.screen) {
          firstTap(end.screen);
        }
      } else if (end.type === "cancel") {
        firstTap(null);
      }
      wash.strokeEnd();
      audio.hose(false);
    },
  });

  const onKeyDown = (event: KeyboardEvent): void => {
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

  return {
    stroke,
    dispose() {
      stroke.dispose();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock);
    },
  };
}
