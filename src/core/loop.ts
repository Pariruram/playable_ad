export interface Loop {
  start(): void;
  stop(): void;
  pause(): void;
  resume(): void;
  readonly paused: boolean;
  dispose(): void;
}

export interface LoopOptions {
  onFrame(dt: number, now: number): void;
  onPause?(): void;
  onResume?(): void;
}

const MAX_DELTA = 0.1;

export function createLoop({ onFrame, onPause, onResume }: LoopOptions): Loop {
  let running = false;
  let manualPaused = false;
  let hidden = false;
  let frame = 0;
  let last = 0;

  const paused = () => manualPaused || hidden;

  const tick = (now: number) => {
    if (!running) {
      return;
    }
    frame = requestAnimationFrame(tick);
    if (paused()) {
      last = now;
      return;
    }
    const dt = last === 0 ? 0 : Math.min((now - last) / 1000, MAX_DELTA);
    last = now;
    onFrame(dt, now);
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
      last = 0;
      onResume?.();
    }
  };

  return {
    start() {
      if (running) {
        return;
      }
      running = true;
      last = 0;
      document.addEventListener("visibilitychange", onVisibility, false);
      frame = requestAnimationFrame(tick);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility, false);
    },
    pause() {
      if (manualPaused) {
        return;
      }
      manualPaused = true;
      onPause?.();
    },
    resume() {
      if (!manualPaused) {
        return;
      }
      manualPaused = false;
      last = 0;
      if (!hidden) {
        onResume?.();
      }
    },
    get paused() {
      return paused();
    },
    dispose() {
      this.stop();
      manualPaused = false;
      hidden = false;
    },
  };
}
