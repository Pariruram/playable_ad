import { Timer, type WebGLRenderer } from "three";

export interface Loop {
  start(): void;
  stop(): void;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
  dispose(): void;
}

export interface LoopOptions {
  renderer: WebGLRenderer;
  onFrame(dt: number, now: number): void;
  onPause?(): void;
  onResume?(): void;
}

const MAX_DELTA = 0.1;

export function createLoop({ renderer, onFrame, onPause, onResume }: LoopOptions): Loop {
  const timer = new Timer();
  let running = false;
  let manualPaused = false;
  let hidden = false;

  const paused = () => manualPaused || hidden;

  const tick = (now: number) => {
    timer.update(now);
    onFrame(Math.min(Math.max(timer.getDelta(), 0), MAX_DELTA), now);
  };

  const sync = () => {
    renderer.setAnimationLoop(running && !paused() ? tick : null);
  };

  const onVisibility = () => {
    const next = document.hidden;
    if (next === hidden) {
      return;
    }
    hidden = next;
    if (hidden) {
      onPause?.();
    } else if (!manualPaused) {
      timer.reset();
      onResume?.();
    }
    sync();
  };

  return {
    start() {
      if (running) {
        return;
      }
      running = true;
      timer.reset();
      document.addEventListener("visibilitychange", onVisibility, false);
      sync();
    },
    stop() {
      running = false;
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", onVisibility, false);
    },
    pause() {
      if (manualPaused) {
        return;
      }
      manualPaused = true;
      onPause?.();
      sync();
    },
    resume() {
      if (!manualPaused) {
        return;
      }
      manualPaused = false;
      timer.reset();
      if (!hidden) {
        onResume?.();
        sync();
      }
    },
    get paused() {
      return paused();
    },
    dispose() {
      this.stop();
      manualPaused = false;
      hidden = false;
      timer.dispose();
    },
  };
}
