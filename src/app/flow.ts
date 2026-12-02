import { TIMING } from "../config";
import { createFlow } from "../core/fsm";
import type { FlowEvent, Phase } from "../core/fsm";
import type { EventBus } from "./events";

/** Per-frame timing result. Discrete transitions already dispatched before returning. */
export interface FlowTick {
  introDone: boolean;
  turnDone: boolean;
  shineProgress: number | null;
  shineDone: boolean;
}

export interface FlowController {
  readonly state: Phase;
  readonly isWashing: () => boolean;
  /** Dispatch an FSM event; emits `flow:change` on success. */
  dispatch(event: FlowEvent): boolean;
  /** Start intro timing (`start` is dispatched by the input activation). */
  beginIntro(now: number): void;
  /** Dispatch `turn` and start the turn timer; returns the start time. */
  beginTurn(now: number): number;
  /** Begin the post-wash shine timer. */
  beginDone(now: number): void;
  /** Advance timed transitions. Call once per frame before stage updates. */
  update(now: number, reducedMotion: boolean): FlowTick;
  reset(): void;
  dispose(): void;
}

const IDLE_TICK: FlowTick = {
  introDone: false,
  turnDone: false,
  shineProgress: null,
  shineDone: false,
};

/**
 * Owns the FSM plus its timed transitions (intro/turn/shine) and forwards every successful
 * transition to `flow:change`. Stage callbacks stay in the caller.
 */
export function createFlowController(flow = createFlow(), bus?: EventBus): FlowController {
  let introAt: number | null = null;
  let turnAt = 0;
  let cleanAt = 0;
  const tick: FlowTick = { ...IDLE_TICK };

  const offChange = bus
    ? flow.on("change", ({ from, to }) => bus.emit("flow:change", { from, to }))
    : null;

  return {
    get state() {
      return flow.state;
    },
    isWashing: () => flow.isWashing(),

    dispatch(event) {
      return flow.dispatch(event);
    },

    beginIntro(now) {
      introAt = now;
    },

    beginTurn(now) {
      flow.dispatch("turn");
      turnAt = now;
      return now;
    },

    beginDone(now) {
      cleanAt = now;
    },

    update(now, reducedMotion) {
      tick.introDone = false;
      tick.turnDone = false;
      tick.shineProgress = null;
      tick.shineDone = false;
      if (flow.state === "intro" && introAt !== null) {
        const progress = Math.min(
          1,
          Math.max(0, (now - introAt) / (reducedMotion ? 1 : TIMING.intro)),
        );
        if (progress === 1) {
          flow.dispatch("introDone");
          introAt = null;
          tick.introDone = true;
        }
      }
      if (flow.state === "turning") {
        const progress = Math.min(
          1,
          Math.max(0, (now - turnAt) / (reducedMotion ? 460 : TIMING.turn)),
        );
        if (progress === 1) {
          flow.dispatch("turnDone");
          tick.turnDone = true;
        }
      }
      if (flow.state === "done") {
        const progress = Math.min(1, Math.max(0, (now - cleanAt) / TIMING.shine));
        tick.shineProgress = progress;
        if (now - cleanAt > 1830) {
          flow.dispatch("shineDone");
          tick.shineDone = true;
        }
      }
      return tick;
    },

    reset() {
      introAt = null;
      turnAt = 0;
      cleanAt = 0;
    },

    dispose() {
      offChange?.();
      flow.clear();
    },
  };
}
