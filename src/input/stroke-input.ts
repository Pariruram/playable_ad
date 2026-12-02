import { Vector3 } from "three";
import { gameBus } from "../app/events";
import type { EventBus } from "../app/events";

/** Screen-space point in CSS pixels (origin top-left). No game state. */
export type ScreenPoint = [number, number];

/** Max screen distance before a move is subdivided. */
const SUBDIVIDE_PX = 7;
/** Cap on subdivisions per source event. */
const MAX_SUBDIVISIONS = 64;

export type StrokeEndType = "up" | "cancel" | "release" | "blur";

export interface StrokeEnd {
  type: StrokeEndType;
  /** Final screen point; set only for `up`. */
  screen: ScreenPoint | null;
}

export interface StrokeInputOptions {
  canvas: HTMLElement;
  /** App-provided gate for pointerdown (e.g. flow); StrokeInput itself keeps no game state. */
  canStart?: (event: PointerEvent) => boolean;
  /** Pointerdown accepted (left button, no active pointer, `canStart` passed); resets internally. */
  onStart?: (screen: ScreenPoint) => void;
  /** Ordered screen points (7 px subdivision, 64 cap); never called on cancel. */
  onMove?: (points: ScreenPoint[]) => void;
  /** Stroke finished: `up` (final point emitted first), `cancel`, mouse `release`, or `blur`. */
  onEnd?: (end: StrokeEnd) => void;
  /** Event bus; defaults to the app-wide `gameBus`. */
  bus?: EventBus;
}

export interface StrokeInput {
  readonly active: number | null;
  readonly lastScreen: ScreenPoint | null;
  /** End the active stroke without emitting `onEnd` (e.g. wash completion). */
  endStroke(): void;
  /** Removes exactly the listeners this instance added. */
  dispose(): void;
}

/**
 * Screen-space pointer stroke source. Canvas `pointerdown`; window `pointermove`/`pointerup`/
 * `pointercancel`/`blur`. Left button only, single active pointer, `setPointerCapture` (try/catch),
 * coalesced events, 7 px subdivision (64 cap), mouse `buttons&1` release, final `pointerup` point
 * before end, no final on cancel. Emits `input:stroke`/`input:tap` on `gameBus`.
 */
export function createStrokeInput(options: StrokeInputOptions): StrokeInput {
  const { canvas, canStart, onStart, onMove, onEnd } = options;
  const bus = options.bus ?? gameBus;

  let active: number | null = null;
  let lastScreen: ScreenPoint | null = null;

  function screen(event: PointerEvent): ScreenPoint {
    return [event.clientX, event.clientY];
  }

  function emitStroke(points: ScreenPoint[]): void {
    if (bus.has("input:stroke")) {
      bus.emit("input:stroke", { points: points.map(([x, y]) => new Vector3(x, y, 0)) });
    }
    onMove?.(points);
  }

  function push(x: number, y: number): void {
    const out: ScreenPoint[] = [];
    if (lastScreen) {
      const dx = x - lastScreen[0];
      const dy = y - lastScreen[1];
      const count = Math.min(
        MAX_SUBDIVISIONS,
        Math.max(1, Math.ceil(Math.hypot(dx, dy) / SUBDIVIDE_PX)),
      );
      for (let index = 1; index <= count; index++) {
        out.push([lastScreen[0] + (dx * index) / count, lastScreen[1] + (dy * index) / count]);
      }
    } else {
      out.push([x, y]);
    }
    lastScreen = [x, y];
    emitStroke(out);
  }

  function finish(type: StrokeEndType, screenPoint: ScreenPoint | null): void {
    if (active === null) {
      return;
    }
    active = null;
    lastScreen = null;
    onEnd?.({ type, screen: screenPoint });
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || active !== null) {
      return;
    }
    if (canStart && !canStart(event)) {
      return;
    }
    active = event.pointerId;
    lastScreen = null;
    try {
      canvas.setPointerCapture(active);
    } catch {
      // Synthetic pointers (QA) are not captured by the browser.
    }
    const point = screen(event);
    onStart?.([point[0], point[1]]);
    push(point[0], point[1]);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== active) {
      return;
    }
    if (event.pointerType === "mouse" && !(event.buttons & 1)) {
      finish("release", null);
      return;
    }
    const samples = event.getCoalescedEvents?.() ?? [];
    if (samples.length) {
      for (const sample of samples) {
        push(sample.clientX, sample.clientY);
      }
    }
    if (!lastScreen || lastScreen[0] !== event.clientX || lastScreen[1] !== event.clientY) {
      push(event.clientX, event.clientY);
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== active) {
      return;
    }
    if (event.type === "pointerup") {
      const point = screen(event);
      // Final `pointerup` point before end; no final on cancel.
      if (lastScreen && (lastScreen[0] !== point[0] || lastScreen[1] !== point[1])) {
        push(point[0], point[1]);
      }
      if (bus.has("input:tap")) {
        bus.emit("input:tap", { x: point[0], y: point[1] });
      }
      finish("up", point);
    } else {
      finish("cancel", null);
    }
  };

  const onBlur = (): void => {
    finish("blur", null);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("blur", onBlur);

  return {
    get active() {
      return active;
    },
    get lastScreen() {
      return lastScreen ? ([lastScreen[0], lastScreen[1]] as ScreenPoint) : null;
    },
    endStroke() {
      active = null;
      lastScreen = null;
    },
    dispose() {
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", onBlur);
    },
  };
}
